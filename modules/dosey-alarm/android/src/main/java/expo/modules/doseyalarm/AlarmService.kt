package expo.modules.doseyalarm

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.speech.tts.TextToSpeech
import android.util.Log
import java.util.Locale

/** A dose that is ringing now. */
data class ActiveAlarm(val entry: AlarmEntry, val scheduledFor: Long) {
  val key: String get() = "${entry.id}@$scheduledFor"
}

/**
 * Rings Dosey: a foreground service that posts the full-screen notification
 * (which opens [AlarmActivity] over the lock screen) and speaks the reminder
 * with the phone's text-to-speech voice, or plays the user's own recording.
 * It runs without the React Native app, so it works with the app closed.
 */
class AlarmService : Service() {
  private val handler = Handler(Looper.getMainLooper())
  private val queue = ArrayList<ActiveAlarm>()
  private var tts: TextToSpeech? = null
  private var ttsReady = false
  private var pendingSpeech = false
  private var player: MediaPlayer? = null
  private var wakeLock: PowerManager.WakeLock? = null
  private var focusRequest: AudioFocusRequest? = null
  private val timeout = Runnable { onTimeout() }

  val current: ActiveAlarm? get() = queue.firstOrNull()
  val waitingCount: Int get() = (queue.size - 1).coerceAtLeast(0)

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    instance = this
    val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
    wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "DoseDuck:alarm").apply {
      setReferenceCounted(false)
      acquire(RING_MILLIS + 60_000)
    }
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == ACTION_STOP) {
      stopAll()
      return START_NOT_STICKY
    }
    val json = intent?.getStringExtra(EXTRA_ENTRY)
    val entry = json?.let { try { AlarmEntry.fromJsonString(it) } catch (e: Exception) { null } }
    if (entry == null) {
      if (queue.isEmpty()) stopSelf()
      return START_NOT_STICKY
    }
    val alarm = ActiveAlarm(entry, intent.getLongExtra(AlarmScheduler.EXTRA_SCHEDULED_FOR, System.currentTimeMillis()))
    val wasIdle = queue.isEmpty()
    if (queue.none { it.key == alarm.key }) queue.add(alarm)

    goForeground()
    if (wasIdle) beginCurrent() else listener?.invoke()
    return START_NOT_STICKY
  }

  private fun goForeground() {
    val alarm = current ?: return
    val notification = buildNotification(this, alarm, ongoing = true, fullScreen = true, waiting = waitingCount)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE && AlarmScheduler.canScheduleExact(this)) {
      // A dose alarm starts by itself, so it runs as an exempt alarm service. Android allows
      // this type for apps that hold the exact-alarm permission.
      startForeground(FOREGROUND_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SYSTEM_EXEMPTED)
    } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      // Older Android, or exact alarms switched off: fall back to the media playback type.
      startForeground(FOREGROUND_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
    } else {
      startForeground(FOREGROUND_ID, notification)
    }
  }

  private fun beginCurrent() {
    val alarm = current ?: return
    handler.removeCallbacks(timeout)
    handler.postDelayed(timeout, RING_MILLIS)
    // Allowed when the app is on screen; otherwise the full-screen intent opens it.
    try {
      startActivity(activityIntent(this, alarm))
    } catch (e: Exception) {
      Log.i(TAG, "Activity start left to the full-screen intent")
    }
    listener?.invoke()
    speak()
  }

  /** Speak the current reminder: the user's recording if set, else Dosey's TTS voice. */
  fun speak() {
    val alarm = current ?: return
    stopSpeech()
    if (alarm.entry.silent) return
    requestFocus()
    val uri = alarm.entry.voiceUri
    if (uri != null && playRecording(uri)) return
    pendingSpeech = true
    val engine = tts
    if (engine == null) {
      tts = TextToSpeech(applicationContext) { status ->
        handler.post {
          ttsReady = status == TextToSpeech.SUCCESS
          if (ttsReady && pendingSpeech) speakNow()
        }
      }
    } else if (ttsReady) {
      speakNow()
    }
  }

  private fun speakNow() {
    val engine = tts ?: return
    val entry = current?.entry ?: return
    pendingSpeech = false
    engine.setAudioAttributes(alarmAttributes)
    val wanted = engine.setLanguage(Locale.forLanguageTag(entry.speechLanguage))
    val text = if (wanted >= TextToSpeech.LANG_AVAILABLE) {
      entry.message
    } else {
      engine.setLanguage(Locale.US)
      entry.fallbackMessage
    }
    // Duck voice (or the normal voice) as chosen in Settings.
    engine.setPitch(entry.voicePitch)
    engine.setSpeechRate(entry.voiceRate)
    for (i in 0 until REPEATS) {
      engine.speak(text, if (i == 0) TextToSpeech.QUEUE_FLUSH else TextToSpeech.QUEUE_ADD, null, "dosey-$i")
      engine.playSilentUtterance(GAP_MILLIS, TextToSpeech.QUEUE_ADD, "gap-$i")
    }
  }

  private fun playRecording(uri: String): Boolean = try {
    var plays = 0
    player = MediaPlayer().apply {
      setAudioAttributes(alarmAttributes)
      setDataSource(applicationContext, Uri.parse(uri))
      prepare()
      setOnCompletionListener { mp ->
        plays++
        if (plays < REPEATS) handler.postDelayed({ if (player === mp) mp.start() }, GAP_MILLIS)
      }
      start()
    }
    true
  } catch (e: Exception) {
    Log.w(TAG, "Could not play the recording, using Dosey's voice", e)
    player?.release()
    player = null
    false
  }

  private fun requestFocus() {
    val am = getSystemService(Context.AUDIO_SERVICE) as AudioManager
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val req = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
        .setAudioAttributes(alarmAttributes)
        .build()
      focusRequest = req
      am.requestAudioFocus(req)
    }
  }

  private fun abandonFocus() {
    val am = getSystemService(Context.AUDIO_SERVICE) as AudioManager
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      focusRequest?.let { am.abandonAudioFocusRequest(it) }
      focusRequest = null
    }
  }

  /** Also called by the alarm screen while Dosey reacts to Taken or Snooze. */
  fun stopSpeech() {
    pendingSpeech = false
    tts?.stop()
    player?.let {
      try { it.stop() } catch (e: Exception) { /* not started */ }
      it.release()
    }
    player = null
  }

  /** The user answered [key] (or it was snoozed); move on to the next dose or stop. */
  fun remove(key: String) {
    val wasCurrent = current?.key == key
    queue.removeAll { it.key == key }
    if (queue.isEmpty()) {
      stopAll()
      return
    }
    goForeground()
    if (wasCurrent) beginCurrent() else listener?.invoke()
  }

  /** Nobody answered: leave a normal notification with the buttons and go quiet. */
  private fun onTimeout() {
    val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    queue.forEach { alarm ->
      nm.notify(alarm.key.hashCode(), buildNotification(this, alarm, ongoing = false, fullScreen = false, waiting = 0))
    }
    queue.clear()
    stopAll()
  }

  private fun stopAll() {
    handler.removeCallbacks(timeout)
    stopSpeech()
    abandonFocus()
    queue.clear()
    listener?.invoke()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
      stopForeground(STOP_FOREGROUND_REMOVE)
    } else {
      @Suppress("DEPRECATION")
      stopForeground(true)
    }
    stopSelf()
  }

  override fun onDestroy() {
    handler.removeCallbacksAndMessages(null)
    stopSpeech()
    abandonFocus()
    tts?.shutdown()
    tts = null
    wakeLock?.let { if (it.isHeld) it.release() }
    if (instance === this) instance = null
    listener?.invoke()
    super.onDestroy()
  }

  companion object {
    private const val TAG = "DoseyAlarm"
    const val EXTRA_ENTRY = "entry"
    const val ACTION_STOP = "expo.modules.doseyalarm.STOP"
    private const val FOREGROUND_ID = 4207
    private const val CHANNEL_VOICE = "dosey-alarm"
    private const val CHANNEL_RING = "dosey-alarm-ring"
    private const val RING_MILLIS = 3 * 60_000L
    private const val REPEATS = 3
    private const val GAP_MILLIS = 2500L

    @Volatile var instance: AlarmService? = null
      private set

    /** Called when the ringing queue changes, so the lock-screen activity can refresh or close. */
    @Volatile var listener: (() -> Unit)? = null

    val alarmAttributes: AudioAttributes = AudioAttributes.Builder()
      .setUsage(AudioAttributes.USAGE_ALARM)
      .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
      .build()

    fun start(context: Context, entry: AlarmEntry, scheduledFor: Long) {
      val intent = Intent(context, AlarmService::class.java).apply {
        putExtra(EXTRA_ENTRY, entry.toJson().toString())
        putExtra(AlarmScheduler.EXTRA_SCHEDULED_FOR, scheduledFor)
      }
      try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
          context.startForegroundService(intent)
        } else {
          context.startService(intent)
        }
      } catch (e: Exception) {
        // Android can refuse a background start (for example without the exact-alarm
        // permission). Still show the full-screen notification, with a ring instead of a voice.
        Log.w(TAG, "Could not start the alarm service", e)
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val alarm = ActiveAlarm(entry, scheduledFor)
        nm.notify(alarm.key.hashCode(), buildNotification(context, alarm, ongoing = false, fullScreen = true, waiting = 0, ring = true))
      }
    }

    fun dismiss(context: Context, entryId: String, scheduledFor: Long) {
      val key = "$entryId@$scheduledFor"
      val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      nm.cancel(key.hashCode())
      instance?.remove(key)
    }

    private fun ensureChannels(context: Context) {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
      val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      if (nm.getNotificationChannel(CHANNEL_VOICE) == null) {
        nm.createNotificationChannel(
          NotificationChannel(CHANNEL_VOICE, "Dosey alarm", NotificationManager.IMPORTANCE_HIGH).apply {
            description = "Dosey appears on screen and speaks when a dose is due"
            setSound(null, null) // Dosey's voice is the sound
            enableVibration(true)
            vibrationPattern = longArrayOf(0, 500, 300, 500, 300, 500)
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
          },
        )
      }
      if (nm.getNotificationChannel(CHANNEL_RING) == null) {
        nm.createNotificationChannel(
          NotificationChannel(CHANNEL_RING, "Dosey alarm (ring)", NotificationManager.IMPORTANCE_HIGH).apply {
            description = "Used when Dosey cannot speak"
            setSound(
              RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
                ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION),
              alarmAttributes,
            )
            enableVibration(true)
            vibrationPattern = longArrayOf(0, 500, 300, 500, 300, 500)
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
          },
        )
      }
    }

    fun activityIntent(context: Context, alarm: ActiveAlarm): Intent =
      Intent(context, AlarmActivity::class.java).apply {
        flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_USER_ACTION
        putExtra(EXTRA_ENTRY, alarm.entry.toJson().toString())
        putExtra(AlarmScheduler.EXTRA_SCHEDULED_FOR, alarm.scheduledFor)
      }

    private fun actionIntent(context: Context, alarm: ActiveAlarm, action: String, index: Int): PendingIntent {
      val intent = Intent(context, ActionReceiver::class.java).apply {
        data = Uri.parse("doseyalarm://action/$action/" + Uri.encode(alarm.key))
        putExtra(ActionReceiver.EXTRA_ACTION, action)
        putExtra(EXTRA_ENTRY, alarm.entry.toJson().toString())
        putExtra(AlarmScheduler.EXTRA_SCHEDULED_FOR, alarm.scheduledFor)
      }
      return PendingIntent.getBroadcast(
        context,
        alarm.key.hashCode() * 31 + index,
        intent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
    }

    private fun smallIcon(context: Context): Int {
      val res = context.resources
      val custom = res.getIdentifier("notification_icon", "drawable", context.packageName)
      return if (custom != 0) custom else context.applicationInfo.icon
    }

    fun buildNotification(
      context: Context,
      alarm: ActiveAlarm,
      ongoing: Boolean,
      fullScreen: Boolean,
      waiting: Int,
      ring: Boolean = false,
    ): Notification {
      ensureChannels(context)
      val entry = alarm.entry
      val open = PendingIntent.getActivity(
        context,
        alarm.key.hashCode(),
        activityIntent(context, alarm),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
      val channel = if (ring || entry.silent) CHANNEL_RING else CHANNEL_VOICE
      val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        Notification.Builder(context, channel)
      } else {
        @Suppress("DEPRECATION")
        Notification.Builder(context).setPriority(Notification.PRIORITY_MAX).setDefaults(Notification.DEFAULT_ALL)
      }
      val text = if (waiting > 0) "${entry.message} (+$waiting more)" else entry.message
      builder
        .setSmallIcon(smallIcon(context))
        .setContentTitle(entry.title)
        .setContentText(text)
        .setStyle(Notification.BigTextStyle().bigText(text))
        .setCategory(Notification.CATEGORY_ALARM)
        .setVisibility(Notification.VISIBILITY_PUBLIC)
        .setColor(Color.parseColor("#1D5CE5"))
        .setOngoing(ongoing)
        .setAutoCancel(!ongoing)
        .setContentIntent(open)
        .setShowWhen(true)
        .setWhen(alarm.scheduledFor)
      if (fullScreen) builder.setFullScreenIntent(open, true)
      val labels = listOf(
        AlarmActions.TAKEN to AlarmStore.text(context, "taken", "Taken"),
        AlarmActions.SNOOZE to AlarmStore.text(context, "snooze", "Snooze"),
        AlarmActions.SKIP to AlarmStore.text(context, "skip", "Skip"),
      )
      labels.forEachIndexed { i, (action, label) ->
        @Suppress("DEPRECATION")
        builder.addAction(Notification.Action.Builder(0, label, actionIntent(context, alarm, action, i)).build())
      }
      return builder.build()
    }
  }
}
