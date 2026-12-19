package expo.modules.doseyalarm

import android.content.Context
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import java.util.Locale

/**
 * Dosey's thank-you after Taken on the lock screen. It has its own short-lived voice,
 * because the alarm service stops (and silences itself) as soon as the dose is answered.
 */
object ThanksVoice {
  private var engine: TextToSpeech? = null

  fun say(context: Context, text: String, fallback: String, language: String, pitch: Float, rate: Float) {
    stop()
    val holder = arrayOfNulls<TextToSpeech>(1)
    val tts = TextToSpeech(context.applicationContext) init@{ status ->
      val e = holder[0] ?: return@init
      if (status != TextToSpeech.SUCCESS) {
        release(e)
        return@init
      }
      e.setAudioAttributes(AlarmService.alarmAttributes)
      val spoken = if (e.setLanguage(Locale.forLanguageTag(language)) >= TextToSpeech.LANG_AVAILABLE) {
        text
      } else {
        e.setLanguage(Locale.US)
        fallback
      }
      // Same tuned voice as the reminder.
      e.setPitch(pitch)
      e.setSpeechRate(rate)
      e.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
        override fun onStart(utteranceId: String?) {}
        override fun onDone(utteranceId: String?) = release(e)
        @Deprecated("Deprecated in Java")
        override fun onError(utteranceId: String?) = release(e)
      })
      e.speak(spoken, TextToSpeech.QUEUE_FLUSH, null, "dosey-thanks")
    }
    holder[0] = tts
    engine = tts
  }

  fun stop() {
    engine?.let { release(it) }
  }

  private fun release(e: TextToSpeech) {
    try {
      e.stop()
      e.shutdown()
    } catch (ex: Exception) {
      // Already shut down.
    }
    if (engine === e) engine = null
  }
}
