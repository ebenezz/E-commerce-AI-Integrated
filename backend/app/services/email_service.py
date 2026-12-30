from email.message import EmailMessage
import html
import logging
import smtplib

from app.core.config import get_settings

logger = logging.getLogger(__name__)


def is_smtp_configured() -> bool:
    settings = get_settings()
    return bool(settings.SMTP_HOST and settings.SMTP_USER and settings.SMTP_PASSWORD)


def send_email(to_email: str, subject: str, html_body: str, text_body: str) -> bool:
    settings = get_settings()
    if not is_smtp_configured():
        return False

    from_email = settings.SMTP_FROM_EMAIL or settings.SMTP_USER
    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = f"{settings.SMTP_FROM_NAME} <{from_email}>"
    msg["To"] = to_email
    msg.set_content(text_body)
    msg.add_alternative(html_body, subtype="html")

    try:
        if settings.SMTP_PORT == 465:
            with smtplib.SMTP_SSL(settings.SMTP_HOST, settings.SMTP_PORT, timeout=15) as server:
                server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
                server.send_message(msg)
        else:
            with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=15) as server:
                server.ehlo()
                server.starttls()
                server.ehlo()
                server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
                server.send_message(msg)
        return True
    except Exception as exc:
        logger.warning("SMTP email delivery failed to %s: %s", to_email, exc)
        return False


def _render_email_shell(badge: str, heading: str, body_html: str) -> str:
    safe_badge = html.escape(badge)
    safe_heading = html.escape(heading)
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{safe_heading}</title>
</head>
<body style="margin:0; padding:0; background-color:#f1f5f9; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif; color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f1f5f9; padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px; background-color:#ffffff; border-radius:20px; overflow:hidden; border:1px solid #e2e8f0; box-shadow:0 10px 30px rgba(15,23,42,0.06);">
          <!-- Brand Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#0B0F19 0%,#1E1B4B 55%,#5B21B6 100%); padding:28px 32px; text-align:left;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td>
                    <span style="display:inline-block; font-size:20px; font-weight:800; letter-spacing:-0.02em; color:#ffffff;">
                      Shop<span style="color:#c4b5fd;">AI</span>
                    </span>
                  </td>
                  <td align="right">
                    <span style="display:inline-block; background-color:rgba(255,255,255,0.14); color:#e9d5ff; font-size:11px; font-weight:700; letter-spacing:0.06em; text-transform:uppercase; padding:5px 12px; border-radius:999px;">
                      {safe_badge}
                    </span>
                  </td>
                </tr>
              </table>
              <h1 style="margin:16px 0 0; font-size:22px; line-height:1.3; font-weight:800; color:#ffffff;">
                {safe_heading}
              </h1>
            </td>
          </tr>

          <!-- Main Content -->
          <tr>
            <td style="padding:32px;">
              {body_html}
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color:#f8fafc; border-top:1px solid #e2e8f0; padding:20px 32px; text-align:center;">
              <p style="margin:0; font-size:12px; color:#64748b; line-height:1.5;">
                Sent by <strong>ShopAI</strong> &bull; AI-Powered Multi-Vendor Marketplace
              </p>
              <p style="margin:6px 0 0; font-size:11px; color:#94a3b8;">
                This is an automated message. Please do not reply directly to this email.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""


def send_password_reset_email(to_email: str, full_name: str, reset_token: str, reset_url: str) -> bool:
    safe_name = html.escape(full_name or "there")
    safe_url = html.escape(reset_url, quote=True)
    safe_token = html.escape(reset_token)

    subject = "Reset your ShopAI password"
    text_body = (
        f"Hi {full_name},\n\n"
        "We received a request to reset your ShopAI password.\n"
        f"Click this link (valid for 15 minutes): {reset_url}\n\n"
        f"Or paste this reset token in the app:\n{reset_token}\n\n"
        "If you did not request this, you can safely ignore this email."
    )

    body_html = f"""
      <p style="margin:0 0 14px; font-size:15px; line-height:1.6; color:#334155;">
        Hi <strong>{safe_name}</strong>,
      </p>
      <p style="margin:0 0 22px; font-size:15px; line-height:1.6; color:#334155;">
        We received a request to reset the password for your ShopAI account. Click the button below to choose a new password. For your security, this link expires in <strong>15 minutes</strong>.
      </p>

      <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 26px;">
        <tr>
          <td style="border-radius:999px; background-color:#5B21B6;">
            <a href="{safe_url}" style="display:inline-block; padding:13px 28px; font-size:14px; font-weight:700; color:#ffffff; text-decoration:none; border-radius:999px;">
              Reset Password &rarr;
            </a>
          </td>
        </tr>
      </table>

      <div style="background-color:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:16px; margin-bottom:20px;">
        <p style="margin:0 0 8px; font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:0.06em; color:#64748b;">
          Or paste this reset token
        </p>
        <p style="margin:0; font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace; font-size:12px; line-height:1.5; color:#1e293b; word-break:break-all;">
          {safe_token}
        </p>
      </div>

      <p style="margin:0; font-size:13px; line-height:1.5; color:#64748b;">
        If you didn&rsquo;t request a password reset, you can safely ignore this email &mdash; your password will remain unchanged.
      </p>
    """
    html_body = _render_email_shell(
        badge="Security",
        heading="Reset Your Password",
        body_html=body_html,
    )
    return send_email(to_email, subject, html_body, text_body)


def send_order_confirmation_email(to_email: str, full_name: str, order_id: int, total_amount: float) -> bool:
    settings = get_settings()
    frontend_url = settings.FRONTEND_URL or "http://localhost:3000"
    if not frontend_url.startswith(("http://", "https://")):
        frontend_url = f"https://{frontend_url}"
    orders_url = html.escape(f"{frontend_url}/orders", quote=True)
    safe_name = html.escape(full_name or "Valued Customer")

    subject = f"ShopAI Order #{order_id} Confirmed"
    text_body = (
        f"Hi {full_name},\n\n"
        f"Thank you for your order! Order #{order_id} (${total_amount:.2f}) has been confirmed and is being prepared.\n"
        f"Track your order here: {frontend_url}/orders\n"
    )

    body_html = f"""
      <p style="margin:0 0 14px; font-size:15px; line-height:1.6; color:#334155;">
        Hi <strong>{safe_name}</strong>,
      </p>
      <p style="margin:0 0 22px; font-size:15px; line-height:1.6; color:#334155;">
        Thank you for shopping with ShopAI! Your payment has been verified and your order is now confirmed and being prepared for shipment.
      </p>

      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f8fafc; border:1px solid #e2e8f0; border-radius:14px; margin-bottom:24px;">
        <tr>
          <td style="padding:18px 20px;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
              <tr>
                <td style="font-size:12px; font-weight:700; text-transform:uppercase; letter-spacing:0.06em; color:#64748b; padding-bottom:6px;">
                  Order Number
                </td>
                <td align="right" style="font-size:12px; font-weight:700; text-transform:uppercase; letter-spacing:0.06em; color:#64748b; padding-bottom:6px;">
                  Total Paid
                </td>
              </tr>
              <tr>
                <td style="font-size:18px; font-weight:800; color:#0f172a;">
                  #{order_id}
                </td>
                <td align="right" style="font-size:18px; font-weight:800; color:#5B21B6;">
                  ${total_amount:.2f}
                </td>
              </tr>
              <tr>
                <td colspan="2" style="padding-top:12px;">
                  <span style="display:inline-block; background-color:#ecfdf5; color:#047857; font-size:12px; font-weight:700; padding:4px 10px; border-radius:999px;">
                    &#10003; Payment Confirmed
                  </span>
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>

      <table role="presentation" cellspacing="0" cellpadding="0">
        <tr>
          <td style="border-radius:999px; background-color:#5B21B6;">
            <a href="{orders_url}" style="display:inline-block; padding:13px 28px; font-size:14px; font-weight:700; color:#ffffff; text-decoration:none; border-radius:999px;">
              Track Your Order &rarr;
            </a>
          </td>
        </tr>
      </table>
    """
    html_body = _render_email_shell(
        badge="Order Confirmed",
        heading=f"Order #{order_id} Confirmed",
        body_html=body_html,
    )
    return send_email(to_email, subject, html_body, text_body)
