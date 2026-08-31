package email

import (
	"errors"
	"fmt"
	"strings"

	"github.com/resend/resend-go/v2"
)

var (
	ErrMissingAPIKey    = errors.New("resend API key is required")
	ErrInvalidRecipient = errors.New("recipient email address cannot be empty")
)

type EmailService interface {
	SendEmail(to string, subject, htmlBody string) (string, error)
	SendOTP(to string, otpCode, purpose string) (string, error)
}

type resendEmailService struct {
	client *resend.Client
	from   string
}

// NewResendEmailService initializes a new Resend email service client.
// If from is empty, it defaults to 'onboarding@resend.dev'.
func NewResendEmailService(apiKey, from string) (EmailService, error) {
	cleanKey := strings.TrimSpace(apiKey)
	if cleanKey == "" {
		return nil, ErrMissingAPIKey
	}

	cleanFrom := strings.TrimSpace(from)
	if cleanFrom == "" {
		cleanFrom = "onboarding@resend.dev"
	}

	client := resend.NewClient(cleanKey)

	return &resendEmailService{
		client: client,
		from:   cleanFrom,
	}, nil
}

// SendEmail sends a generic HTML email using Resend.
func (s *resendEmailService) SendEmail(to string, subject, htmlBody string) (string, error) {
	recipient := strings.TrimSpace(to)
	if recipient == "" {
		return "", ErrInvalidRecipient
	}

	params := &resend.SendEmailRequest{
		From:    s.from,
		To:      []string{recipient},
		Subject: strings.TrimSpace(subject),
		Html:    htmlBody,
	}

	sent, err := s.client.Emails.Send(params)
	if err != nil {
		return "", fmt.Errorf("failed to send email via Resend: %w", err)
	}

	return sent.Id, nil
}

// SendOTP sends a styled OTP verification email for registration, login, or recovery.
func (s *resendEmailService) SendOTP(to string, otpCode, purpose string) (string, error) {
	subject := fmt.Sprintf("Your TemariCom Verification Code: %s", otpCode)
	htmlBody := fmt.Sprintf(`
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>TemariCom Verification Code</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f4f6f8; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
    <table role="presentation" width="100%%" cellspacing="0" cellpadding="0" style="background-color: #f4f6f8; padding: 40px 0;">
        <tr>
            <td align="center">
                <table role="presentation" width="100%%" style="max-width: 480px; background-color: #ffffff; border-radius: 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.05); padding: 32px; text-align: center;">
                    <tr>
                        <td>
                            <h1 style="color: #1a1f36; font-size: 24px; font-weight: 700; margin: 0 0 16px 0;">TemariCom</h1>
                            <p style="color: #4f566b; font-size: 15px; line-height: 24px; margin: 0 0 24px 0;">
                                Use the verification code below to complete your %s on <strong>TemariCom</strong>.
                            </p>
                            <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 18px; margin: 0 0 24px 0;">
                                <span style="font-family: 'Courier New', Courier, monospace; font-size: 32px; font-weight: 700; letter-spacing: 8px; color: #2563eb;">%s</span>
                            </div>
                            <p style="color: #697386; font-size: 13px; line-height: 20px; margin: 0 0 16px 0;">
                                This code is valid for <strong>10 minutes</strong>. If you did not request this code, you can safely ignore this email.
                            </p>
                            <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 24px 0;" />
                            <p style="color: #a3acb9; font-size: 12px; margin: 0;">
                                &copy; TemariCom. All rights reserved.
                            </p>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>
`, strings.ToLower(purpose), otpCode)

	return s.SendEmail(to, subject, htmlBody)
}
