<?php
/**
 * Event Logging & Admin Email Notification System
 */

require_once __DIR__ . '/db.php';
require_once __DIR__ . '/SmtpMailer.php';

function mm_get_smtp_settings(PDO $pdo): array {
    $row = $pdo->query("SELECT * FROM smtp_settings WHERE id = 1")->fetch();
    return $row ?: [
        'enabled' => 0,
        'host' => '',
        'port' => 587,
        'encryption' => 'tls',
        'username' => '',
        'password' => '',
        'from_email' => '',
        'from_name' => 'MoneyManager',
        'admin_email' => '',
        'notify_all_events' => 1,
    ];
}

function mm_send_smtp_email(PDO $pdo, string $toEmail, string $subject, string $htmlBody): array {
    $smtp = mm_get_smtp_settings($pdo);
    if (empty($smtp['enabled'])) {
        return ['ok' => false, 'error' => 'SMTP is disabled in Admin Settings.'];
    }
    $mailer = new SmtpMailer($smtp);
    return $mailer->send($toEmail, $subject, $htmlBody);
}

function mm_log_event(PDO $pdo, string $eventType, string $title, string $details = '', ?int $userId = null, ?string $userEmail = null, bool $forceNotifyAdmin = false): void {
    $ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
    $emailSent = 0;

    try {
        $smtp = mm_get_smtp_settings($pdo);
        $shouldNotify = !empty($smtp['enabled']) && (!empty($smtp['notify_all_events']) || $forceNotifyAdmin);

        if ($shouldNotify) {
            $adminEmail = trim((string)($smtp['admin_email'] ?? ''));
            if (empty($adminEmail)) {
                $adm = $pdo->query("SELECT email FROM users WHERE role = 'admin' ORDER BY id ASC LIMIT 1")->fetch();
                $adminEmail = $adm['email'] ?? '';
            }

            if (!empty($adminEmail) && filter_var($adminEmail, FILTER_VALIDATE_EMAIL)) {
                $safeType = htmlspecialchars($eventType, ENT_QUOTES, 'UTF-8');
                $safeTitle = htmlspecialchars($title, ENT_QUOTES, 'UTF-8');
                $safeDetails = nl2br(htmlspecialchars($details, ENT_QUOTES, 'UTF-8'));
                $safeActor = htmlspecialchars($userEmail ?? 'System', ENT_QUOTES, 'UTF-8');
                $safeIp = htmlspecialchars($ip, ENT_QUOTES, 'UTF-8');
                $time = date('Y-m-d H:i:s');

                $html = SmtpMailer::renderEmailTemplate(
                    "Admin Event Alert",
                    "Event: {$safeType}",
                    "<p><strong>{$safeTitle}</strong></p>
                     <table style='width:100%;border-collapse:collapse;margin-top:14px;font-size:13px;'>
                       <tr><td style='padding:8px;border-bottom:1px solid #E2E8F0;color:#64748B;width:120px;'>Actor</td><td style='padding:8px;border-bottom:1px solid #E2E8F0;font-weight:600;'>{$safeActor}</td></tr>
                       <tr><td style='padding:8px;border-bottom:1px solid #E2E8F0;color:#64748B;'>Event Type</td><td style='padding:8px;border-bottom:1px solid #E2E8F0;font-family:monospace;'>{$safeType}</td></tr>
                       <tr><td style='padding:8px;border-bottom:1px solid #E2E8F0;color:#64748B;'>IP Address</td><td style='padding:8px;border-bottom:1px solid #E2E8F0;'>{$safeIp}</td></tr>
                       <tr><td style='padding:8px;border-bottom:1px solid #E2E8F0;color:#64748B;'>Timestamp</td><td style='padding:8px;border-bottom:1px solid #E2E8F0;'>{$time}</td></tr>
                     </table>
                     " . ($safeDetails ? "<div style='margin-top:16px;padding:12px 14px;background:#F8FAFC;border-left:3px solid #10B981;border-radius:6px;font-size:13px;'>{$safeDetails}</div>" : "")
                );

                $mailer = new SmtpMailer($smtp);
                $res = $mailer->send($adminEmail, "[MoneyManager] {$title}", $html);
                if (!empty($res['ok'])) {
                    $emailSent = 1;
                }
            }
        }
    } catch (Throwable $e) {
        // Never break user workflow if email fails
    }

    try {
        $stmt = $pdo->prepare("INSERT INTO event_logs (user_id, user_email, event_type, title, details, ip_address, email_sent, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
        $stmt->execute([
            $userId,
            $userEmail,
            $eventType,
            $title,
            $details,
            $ip,
            $emailSent,
            date('Y-m-d H:i:s'),
        ]);
    } catch (Throwable $e) {
        // Ignore logging failure
    }
}
