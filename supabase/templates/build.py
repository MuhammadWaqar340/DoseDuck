"""Builds DoseDuck's branded Supabase Auth email templates.

Run: python3 supabase/templates/build.py
Writes one .html file per template next to this script, plus subjects.json.
Paste each file into Supabase > Authentication > Emails > Templates (custom SMTP
must be on, or free-tier projects can't edit templates).

Placeholders like {{ .ConfirmationURL }} are Supabase's Go template variables.
Links use .ConfirmationURL so the app's PKCE flow (auth-callback screen) keeps working.
"""
import json
import pathlib

HERE = pathlib.Path(__file__).parent
SITE = "https://doseduck.wackispace.com"
SUPPORT = "support@wackispace.com"

NAVY, ROYAL, TEXT, MUTED = "#11307F", "#1B55D6", "#0D1B3E", "#525F80"
PRIMARY, BG, BORDER, YELLOW_SOFT = "#1D5CE5", "#F5F8FF", "#DCE4F7", "#FFF3CC"
FONT = "'Nunito','Segoe UI',Roboto,Helvetica,Arial,sans-serif"


def layout(preheader, heading, body_html, action_html, small_print):
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only">
<title>DoseDuck</title>
<link href="https://fonts.googleapis.com/css2?family=Nunito:wght@400;700;800&display=swap" rel="stylesheet">
</head>
<body style="margin:0;padding:0;background:{BG};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">{preheader}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:{BG};">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;background:#FFFFFF;border:1px solid {BORDER};border-radius:24px;overflow:hidden;">
<tr><td align="center" style="background:{ROYAL};background-image:linear-gradient(160deg,{NAVY},{ROYAL});padding:28px 24px 20px;">
<img src="{SITE}/assets/apple-touch-icon.png" width="96" height="96" alt="Dosey the duck" style="display:block;border:0;border-radius:24px;">
<div style="font-family:{FONT};font-size:20px;font-weight:800;color:#FFFFFF;padding-top:12px;letter-spacing:0.2px;">DoseDuck</div>
</td></tr>
<tr><td style="padding:32px 32px 8px;font-family:{FONT};color:{TEXT};">
<h1 style="margin:0 0 12px;font-size:24px;line-height:1.3;font-weight:800;color:{TEXT};">{heading}</h1>
{body_html}
</td></tr>
<tr><td align="center" style="padding:16px 32px 8px;">{action_html}</td></tr>
<tr><td style="padding:16px 32px 28px;font-family:{FONT};font-size:14px;line-height:1.5;color:{MUTED};">{small_print}</td></tr>
</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;">
<tr><td align="center" style="padding:20px 16px 0;font-family:{FONT};font-size:13px;line-height:1.6;color:{MUTED};">
Need a hand? Write to <a href="mailto:{SUPPORT}" style="color:{PRIMARY};text-decoration:none;font-weight:700;">{SUPPORT}</a><br>
<a href="{SITE}" style="color:{MUTED};text-decoration:underline;">doseduck.wackispace.com</a> &middot; DoseDuck is made by WackiSpace
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>
"""


def para(text):
    return f'<p style="margin:0 0 14px;font-size:16px;line-height:1.6;color:{TEXT};">{text}</p>'


def button(label, url="{{ .ConfirmationURL }}"):
    return (
        f'<table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0"><tr>'
        f'<td align="center" bgcolor="{PRIMARY}" style="border-radius:999px;">'
        f'<a href="{url}" style="display:inline-block;padding:15px 32px;font-family:{FONT};font-size:16px;'
        f'font-weight:800;color:#FFFFFF;text-decoration:none;border-radius:999px;">{label}</a>'
        f"</td></tr></table>"
    )


def code_box(code="{{ .Token }}"):
    return (
        f'<div style="display:inline-block;background:{YELLOW_SOFT};border-radius:16px;padding:14px 28px;'
        f'font-family:Menlo,Consolas,monospace;font-size:30px;font-weight:700;letter-spacing:8px;color:{TEXT};">{code}</div>'
    )


def PHONE_BUTTON(label):
    return (
        f'<p style="margin:20px 0 12px;font-family:{FONT};font-size:14px;line-height:1.5;color:{MUTED};">'
        f"Reading this on the phone with DoseDuck? Tap the button instead.</p>" + button(label)
    )


FALLBACK = (
    f'Button not working? Copy this link into your browser:<br>'
    f'<a href="{{{{ .ConfirmationURL }}}}" style="color:{PRIMARY};word-break:break-all;">{{{{ .ConfirmationURL }}}}</a>'
)

TEMPLATES = {
    "confirm-signup": dict(
        subject="Confirm your DoseDuck account",
        preheader="Type this code in DoseDuck to finish signing up.",
        heading="Quack! You're almost in.",
        body=para("Thanks for joining DoseDuck. Type this code in the app to confirm your email, "
                  "and Dosey will start keeping an eye on your doses."),
        action=code_box() + PHONE_BUTTON("Confirm my email"),
        small="The code works once. If you didn't sign up for DoseDuck, you can ignore this email.",
    ),
    "reset-password": dict(
        subject="Reset your DoseDuck password",
        preheader="Type this code in DoseDuck to choose a new password.",
        heading="Forgot your password? No worries.",
        body=para("Dosey got your request for <strong>{{ .Email }}</strong>. "
                  "Type this code in the app to choose a new password."),
        action=code_box() + PHONE_BUTTON("Choose a new password"),
        small="The code works once. If you didn't ask for this, you can ignore this email. Your password stays the same.",
    ),
    "magic-link": dict(
        subject="Your DoseDuck sign-in link",
        preheader="Tap to sign in to DoseDuck.",
        heading="Here's your sign-in link",
        body=para("Tap the button below to sign in to DoseDuck. The link works once."),
        action=button("Sign in to DoseDuck"),
        small=f"{FALLBACK}<br><br>If you didn't ask to sign in, you can ignore this email.",
    ),
    "change-email": dict(
        subject="Confirm your new email for DoseDuck",
        preheader="Confirm the new email address on your DoseDuck account.",
        heading="Confirm your new email",
        body=para("You asked to change your DoseDuck email from <strong>{{ .Email }}</strong> "
                  "to <strong>{{ .NewEmail }}</strong>. Tap the button below to confirm it."),
        action=button("Confirm new email"),
        small=f"{FALLBACK}<br><br>If you didn't ask for this change, please write to us at {SUPPORT}.",
    ),
    "invite": dict(
        subject="You're invited to DoseDuck",
        preheader="Someone invited you to DoseDuck.",
        heading="You're invited to DoseDuck",
        body=para("You've been invited to join DoseDuck, the friendly medicine reminder with Dosey the duck. "
                  "Tap the button below to accept and set up your account."),
        action=button("Accept the invite"),
        small=f"{FALLBACK}<br><br>If you weren't expecting this, you can ignore this email.",
    ),
    "reauthentication": dict(
        subject="Your DoseDuck confirmation code",
        preheader="Use this code to confirm it's you.",
        heading="Confirm it's you",
        body=para("Enter this code in DoseDuck to finish what you started:"),
        action=code_box(),
        small="If you didn't ask for a code, you can ignore this email. Please keep this code to yourself.",
    ),
}

subjects = {}
for name, t in TEMPLATES.items():
    html = layout(t["preheader"], t["heading"], t["body"], t["action"], t["small"])
    (HERE / f"{name}.html").write_text(html)
    subjects[name] = t["subject"]
(HERE / "subjects.json").write_text(json.dumps(subjects, indent=2) + "\n")
print("wrote", ", ".join(TEMPLATES))
