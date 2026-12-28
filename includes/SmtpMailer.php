<?php
/**
 * Pure PHP Zero-Dependency SMTP Mailer (TLS / SSL / AUTH LOGIN)
 * Works out-of-the-box on any free PHP hosting without Composer.
 */

class SmtpMailer {
    private string $host;
    private int $port;
    private string $encryption; // 'tls', 'ssl', 'none'
    private string $username;
    private string $password;
    private string $fromEmail;
    private string $fromName;
    private int $timeout = 20;
    private array $debugLog = [];

    public function __construct(array $cfg) {
        $this->host       = trim((string)($cfg['host'] ?? ''));
        $this->port       = (int)($cfg['port'] ?? 587);
        $this->encryption = strtolower(trim((string)($cfg['encryption'] ?? 'tls')));
        $this->username   = trim((string)($cfg['username'] ?? ''));
        $this->password   = (string)($cfg['password'] ?? '');
        $this->fromEmail  = trim((string)($cfg['from_email'] ?? $this->username));
        $this->fromName   = trim((string)($cfg['from_name'] ?? 'MoneyManager'));
    }

    public function getDebugLog(): array {
        return $this->debugLog;
    }

    public function send(string $toEmail, string $subject, string $htmlBody, ?string $textBody = null): array {
        if (empty($this->host) || empty($this->username) || empty($this->password)) {
            return ['ok' => false, 'error' => 'SMTP host, username, or password is not configured.'];
        }

        $toEmail = trim($toEmail);
        if (!filter_var($toEmail, FILTER_VALIDATE_EMAIL)) {
            return ['ok' => false, 'error' => 'Invalid recipient email address.'];
        }

        $fromEmail = filter_var($this->fromEmail, FILTER_VALIDATE_EMAIL) ? $this->fromEmail : $this->username;
        $textBody = $textBody ?? strip_tags(str_replace(['<br>', '<br/>', '<br />', '</p>'], "\n", $htmlBody));

        $remote = ($this->encryption === 'ssl' ? 'ssl://' : 'tcp://') . $this->host . ':' . $this->port;
        $errno = 0;
        $errstr = '';

        $ctx = stream_context_create([
            'ssl' => [
                'verify_peer' => false,
                'verify_peer_name' => false,
                'allow_self_signed' => true,
            ]
        ]);

        $socket = @stream_socket_client($remote, $errno, $errstr, $this->timeout, STREAM_CLIENT_CONNECT, $ctx);
        if (!$socket) {
            return ['ok' => false, 'error' => "Connection failed ({$errno}): {$errstr}"];
        }

        stream_set_timeout($socket, $this->timeout);

        try {
            $this->expectCode($socket, 220);

            $serverName = $_SERVER['SERVER_NAME'] ?? 'localhost';
            $this->sendCmd($socket, "EHLO {$serverName}", [250]);

            if ($this->encryption === 'tls') {
                $this->sendCmd($socket, "STARTTLS", [220]);
                $cryptoOk = @stream_socket_enable_crypto($socket, true, STREAM_CRYPTO_METHOD_TLS_CLIENT | STREAM_CRYPTO_METHOD_TLSv1_2_CLIENT);
                if (!$cryptoOk) {
                    throw new RuntimeException('Failed to enable STARTTLS encryption.');
                }
                $this->sendCmd($socket, "EHLO {$serverName}", [250]);
            }

            // AUTH LOGIN
            $this->sendCmd($socket, "AUTH LOGIN", [334]);
            $this->sendCmd($socket, base64_encode($this->username), [334]);
            $this->sendCmd($socket, base64_encode($this->password), [235]);

            // MAIL FROM / RCPT TO
            $this->sendCmd($socket, "MAIL FROM:<{$fromEmail}>", [250]);
            $this->sendCmd($socket, "RCPT TO:<{$toEmail}>", [250, 251]);

            // DATA
            $this->sendCmd($socket, "DATA", [354]);

            $boundary = '==MM_PART_' . bin2hex(random_bytes(8));
            $encodedSubject = '=?UTF-8?B?' . base64_encode($subject) . '?=';
            $encodedFromName = '=?UTF-8?B?' . base64_encode($this->fromName) . '?=';
            $date = date('r');
            $msgId = '<' . bin2hex(random_bytes(12)) . '@' . ($serverName ?: 'moneymanager.local') . '>';

            $headers = [
                "Date: {$date}",
                "Message-ID: {$msgId}",
                "From: {$encodedFromName} <{$fromEmail}>",
                "To: <{$toEmail}>",
                "Subject: {$encodedSubject}",
                "MIME-Version: 1.0",
                "Content-Type: multipart/alternative; boundary=\"{$boundary}\"",
            ];

            $body  = implode("\r\n", $headers) . "\r\n\r\n";
            $body .= "--{$boundary}\r\n";
            $body .= "Content-Type: text/plain; charset=UTF-8\r\n";
            $body .= "Content-Transfer-Encoding: base64\r\n\r\n";
            $body .= chunk_split(base64_encode($textBody)) . "\r\n";

            $body .= "--{$boundary}\r\n";
            $body .= "Content-Type: text/html; charset=UTF-8\r\n";
            $body .= "Content-Transfer-Encoding: base64\r\n\r\n";
            $body .= chunk_split(base64_encode($htmlBody)) . "\r\n";
            $body .= "--{$boundary}--\r\n.";

            // Dot-stuffing safety for single dot lines
            fwrite($socket, $body . "\r\n");
            $this->expectCode($socket, 250);

            $this->sendCmd($socket, "QUIT", [221]);
            @fclose($socket);
            return ['ok' => true];
        } catch (Throwable $e) {
            @fclose($socket);
            return ['ok' => false, 'error' => $e->getMessage()];
        }
    }

    private function sendCmd($socket, string $cmd, array $expectedCodes): string {
        $safeLog = (stripos($cmd, 'AUTH') === false && strlen($cmd) < 120) ? $cmd : substr($cmd, 0, 20) . '...';
        $this->debugLog[] = "C: {$safeLog}";
        fwrite($socket, $cmd . "\r\n");
        return $this->expectCode($socket, $expectedCodes);
    }

    private function expectCode($socket, int|array $expected): string {
        $expectedList = is_array($expected) ? $expected : [$expected];
        $response = '';
        while (($line = fgets($socket, 515)) !== false) {
            $response .= $line;
            if (strlen($line) < 4 || $line[3] === ' ') {
                break;
            }
        }
        $this->debugLog[] = "S: " . trim($response);
        $code = (int)substr(trim($response), 0, 3);
        if (!in_array($code, $expectedList, true)) {
            throw new RuntimeException("SMTP Error (expected " . implode('/', $expectedList) . ", got {$code}): " . trim($response));
        }
        return $response;
    }

    public static function renderEmailTemplate(string $title, string $subtitle, string $contentHtml, ?string $ctaText = null, ?string $ctaUrl = null): string {
        $ctaHtml = '';
        if ($ctaText && $ctaUrl) {
            $safeUrl = htmlspecialchars($ctaUrl, ENT_QUOTES, 'UTF-8');
            $safeText = htmlspecialchars($ctaText, ENT_QUOTES, 'UTF-8');
            $ctaHtml = "<div style='margin:28px 0;text-align:center;'>
                <a href='{$safeUrl}' style='display:inline-block;padding:14px 28px;background:linear-gradient(135deg,#10B981,#059669);color:#ffffff;font-weight:700;font-size:14px;text-decoration:none;border-radius:12px;box-shadow:0 4px 14px rgba(16,185,129,0.35);'>{$safeText}</a>
            </div>";
        }

        $safeTitle = htmlspecialchars($title, ENT_QUOTES, 'UTF-8');
        $safeSub   = htmlspecialchars($subtitle, ENT_QUOTES, 'UTF-8');
        $year      = date('Y');

        return "<!DOCTYPE html>
<html>
<head><meta charset='UTF-8'></head>
<body style='margin:0;padding:0;background-color:#0B1323;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1E293B;'>
  <div style='max-width:580px;margin:32px auto;padding:0 16px;'>
    <div style='background:#14213D;border-radius:20px 20px 0 0;padding:28px 32px;text-align:center;border-bottom:2px solid #10B981;'>
      <div style='display:inline-block;width:44px;height:44px;line-height:44px;border-radius:12px;background:#0B1323;border:1px solid #1E293B;color:#34D399;font-weight:800;font-size:20px;margin-bottom:10px;'>MM</div>
      <h1 style='margin:0;color:#FFFFFF;font-size:22px;font-weight:800;letter-spacing:-0.02em;'>{$safeTitle}</h1>
      <p style='margin:6px 0 0;color:#94A3B8;font-size:13px;'>{$safeSub}</p>
    </div>
    <div style='background:#FFFFFF;border-radius:0 0 20px 20px;padding:32px;box-shadow:0 12px 32px rgba(0,0,0,0.25);'>
      <div style='font-size:14px;line-height:1.65;color:#334155;'>
        {$contentHtml}
      </div>
      {$ctaHtml}
      <hr style='border:none;border-top:1px solid #E2E8F0;margin:28px 0 18px;'>
      <p style='margin:0;font-size:11px;color:#94A3B8;text-align:center;'>
        Sent automatically by <strong>MoneyManager</strong> &bull; &copy; {$year}
      </p>
    </div>
  </div>
</body>
</html>";
    }
}
