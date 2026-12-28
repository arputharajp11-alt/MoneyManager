<?php
require_once __DIR__ . '/includes/bootstrap.php';

if (!mm_is_installed()) {
    mm_json(['ok' => false, 'error' => 'Not installed'], 503);
}

$pdo = mm_get_db();
$user = mm_current_user($pdo);
if (!$user) {
    mm_json(['ok' => false, 'error' => 'Unauthorized'], 401);
}

$userId = (int)$user['id'];
$isAdmin = ($user['role'] === 'admin');
$action = $_GET['action'] ?? $_POST['action'] ?? '';

// Read JSON body if sent
$rawBody = file_get_contents('php://input');
$jsonBody = [];
if ($rawBody && str_contains($_SERVER['CONTENT_TYPE'] ?? '', 'application/json')) {
    $decoded = json_decode($rawBody, true);
    if (is_array($decoded)) {
        $jsonBody = $decoded;
        if (empty($action) && !empty($decoded['action'])) {
            $action = $decoded['action'];
        }
    }
}

$input = array_merge($_POST, $jsonBody);

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $csrf = $input['csrf_token'] ?? $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if (!mm_verify_csrf($csrf)) {
        mm_json(['ok' => false, 'error' => 'Invalid CSRF token. Please refresh the page.'], 403);
    }
}

function mm_uid(string $prefix = 'id'): string {
    return $prefix . '_' . bin2hex(random_bytes(8));
}

function mm_advance_due_date(string $dateStr, string $freq): string {
    $dt = new DateTime($dateStr ?: 'today');
    switch ($freq) {
        case 'daily':   $dt->modify('+1 day'); break;
        case 'weekly':  $dt->modify('+7 days'); break;
        case 'yearly':  $dt->modify('+1 year'); break;
        case 'monthly':
        default:        $dt->modify('+1 month'); break;
    }
    return $dt->format('Y-m-d');
}

function mm_check_budget_alert(PDO $pdo, array $user, string $monthPrefix): void {
    $uid = (int)$user['id'];
    $sStmt = $pdo->prepare("SELECT overall_monthly_budget FROM user_settings WHERE user_id = ?");
    $sStmt->execute([$uid]);
    $limit = (float)($sStmt->fetch()['overall_monthly_budget'] ?? 0);
    if ($limit <= 0) return;

    $eStmt = $pdo->prepare("SELECT COALESCE(SUM(amount), 0) AS total FROM expenses WHERE user_id = ? AND expense_date LIKE ?");
    $eStmt->execute([$uid, $monthPrefix . '%']);
    $spent = (float)($eStmt->fetch()['total'] ?? 0);
    $pct = ($spent / $limit) * 100;

    if ($pct >= 100) {
        mm_log_event($pdo, 'BUDGET_EXCEEDED', 'Monthly Budget Exceeded', "{$user['name']} reached " . round($pct, 1) . "% of their monthly budget ({$spent} / {$limit}).", $uid, $user['email']);
    } elseif ($pct >= 80) {
        mm_log_event($pdo, 'BUDGET_WARNING', 'Monthly Budget Warning (80%+)', "{$user['name']} reached " . round($pct, 1) . "% of their monthly budget ({$spent} / {$limit}).", $uid, $user['email']);
    }
}

try {
    switch ($action) {
        case 'get_state': {
            $sStmt = $pdo->prepare("SELECT * FROM user_settings WHERE user_id = ?");
            $sStmt->execute([$userId]);
            $settings = $sStmt->fetch();
            if (!$settings) {
                mm_create_default_user_settings($pdo, $userId);
                $sStmt->execute([$userId]);
                $settings = $sStmt->fetch();
            }
            $settings['category_budgets'] = json_decode($settings['category_budgets'] ?: '{}', true) ?: [];

            $eStmt = $pdo->prepare("SELECT * FROM expenses WHERE user_id = ? ORDER BY expense_date DESC, expense_time DESC, created_at DESC");
            $eStmt->execute([$userId]);
            $expenses = $eStmt->fetchAll();

            $rStmt = $pdo->prepare("SELECT * FROM recurring_expenses WHERE user_id = ? ORDER BY next_due_date ASC");
            $rStmt->execute([$userId]);
            $recurring = $rStmt->fetchAll();

            $gStmt = $pdo->prepare("SELECT * FROM savings_goals WHERE user_id = ? ORDER BY created_at DESC");
            $gStmt->execute([$userId]);
            $goals = $gStmt->fetchAll();

            mm_json([
                'ok' => true,
                'user' => $user,
                'settings' => $settings,
                'expenses' => $expenses,
                'recurring' => $recurring,
                'goals' => $goals,
            ]);
        }

        case 'save_expense': {
            $id       = trim((string)($input['id'] ?? ''));
            $title    = trim((string)($input['title'] ?? ''));
            $amount   = (float)($input['amount'] ?? 0);
            $category = trim((string)($input['category'] ?? 'Other'));
            $date     = trim((string)($input['expense_date'] ?? date('Y-m-d')));
            $time     = trim((string)($input['expense_time'] ?? date('H:i')));
            $method   = trim((string)($input['payment_method'] ?? 'UPI'));
            $desc     = trim((string)($input['description'] ?? ''));
            $receipt  = $input['receipt_image'] ?? null;
            $nowMs    = (int)(microtime(true) * 1000);

            if ($title === '' || $amount <= 0) {
                mm_json(['ok' => false, 'error' => 'Title and positive amount are required.'], 400);
            }

            if ($id !== '') {
                $stmt = $pdo->prepare("UPDATE expenses SET title=?, amount=?, category=?, expense_date=?, expense_time=?, payment_method=?, description=?, receipt_image=?, updated_at=? WHERE id=? AND user_id=?");
                $stmt->execute([$title, $amount, $category, $date, $time, $method, $desc, $receipt, $nowMs, $id, $userId]);
                mm_log_event($pdo, 'EXPENSE_UPDATED', 'Expense Updated', "{$user['name']} updated '{$title}' ({$amount}) in {$category}.", $userId, $user['email']);
            } else {
                $id = mm_uid('exp');
                $stmt = $pdo->prepare("INSERT INTO expenses (id, user_id, title, amount, category, expense_date, expense_time, payment_method, description, receipt_image, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
                $stmt->execute([$id, $userId, $title, $amount, $category, $date, $time, $method, $desc, $receipt, $nowMs, $nowMs]);
                mm_log_event($pdo, 'EXPENSE_ADDED', 'New Expense Added', "{$user['name']} added '{$title}' ({$amount}) in {$category}.", $userId, $user['email']);
            }

            mm_check_budget_alert($pdo, $user, substr($date, 0, 7));
            mm_json(['ok' => true, 'id' => $id]);
        }

        case 'delete_expense': {
            $id = trim((string)($input['id'] ?? ''));
            $stmt = $pdo->prepare("DELETE FROM expenses WHERE id = ? AND user_id = ?");
            $stmt->execute([$id, $userId]);
            mm_log_event($pdo, 'EXPENSE_DELETED', 'Expense Deleted', "{$user['name']} deleted expense ID {$id}.", $userId, $user['email']);
            mm_json(['ok' => true]);
        }

        case 'save_recurring': {
            $id      = trim((string)($input['id'] ?? ''));
            $title   = trim((string)($input['title'] ?? ''));
            $amount  = (float)($input['amount'] ?? 0);
            $cat     = trim((string)($input['category'] ?? 'Bills'));
            $method  = trim((string)($input['payment_method'] ?? 'UPI'));
            $freq    = trim((string)($input['frequency'] ?? 'monthly'));
            $dueDate = trim((string)($input['next_due_date'] ?? date('Y-m-d')));
            $desc    = trim((string)($input['description'] ?? ''));
            $nowMs   = (int)(microtime(true) * 1000);

            if ($title === '' || $amount <= 0) {
                mm_json(['ok' => false, 'error' => 'Title and positive amount are required.'], 400);
            }

            if ($id !== '') {
                $pdo->prepare("UPDATE recurring_expenses SET title=?, amount=?, category=?, payment_method=?, frequency=?, next_due_date=?, description=? WHERE id=? AND user_id=?")
                    ->execute([$title, $amount, $cat, $method, $freq, $dueDate, $desc, $id, $userId]);
            } else {
                $id = mm_uid('rec');
                $pdo->prepare("INSERT INTO recurring_expenses (id, user_id, title, amount, category, payment_method, frequency, next_due_date, active, description, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)")
                    ->execute([$id, $userId, $title, $amount, $cat, $method, $freq, $dueDate, $desc, $nowMs]);
                mm_log_event($pdo, 'RECURRING_ADDED', 'Recurring Bill Created', "{$user['name']} created recurring bill '{$title}' ({$amount} / {$freq}).", $userId, $user['email']);
            }
            mm_json(['ok' => true, 'id' => $id]);
        }

        case 'toggle_recurring': {
            $id = trim((string)($input['id'] ?? ''));
            $pdo->prepare("UPDATE recurring_expenses SET active = CASE WHEN active = 1 THEN 0 ELSE 1 END WHERE id = ? AND user_id = ?")
                ->execute([$id, $userId]);
            mm_json(['ok' => true]);
        }

        case 'delete_recurring': {
            $id = trim((string)($input['id'] ?? ''));
            $pdo->prepare("DELETE FROM recurring_expenses WHERE id = ? AND user_id = ?")->execute([$id, $userId]);
            mm_json(['ok' => true]);
        }

        case 'log_recurring': {
            $id = trim((string)($input['id'] ?? ''));
            $stmt = $pdo->prepare("SELECT * FROM recurring_expenses WHERE id = ? AND user_id = ?");
            $stmt->execute([$id, $userId]);
            $rec = $stmt->fetch();
            if (!$rec) mm_json(['ok' => false, 'error' => 'Not found'], 404);

            $today = date('Y-m-d');
            $nowMs = (int)(microtime(true) * 1000);
            $expId = mm_uid('exp');
            $pdo->prepare("INSERT INTO expenses (id, user_id, title, amount, category, expense_date, expense_time, payment_method, description, recurring_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
                ->execute([$expId, $userId, $rec['title'], $rec['amount'], $rec['category'], $today, date('H:i'), $rec['payment_method'], $rec['description'], $rec['id'], $nowMs, $nowMs]);

            $nextDue = mm_advance_due_date($rec['next_due_date'], $rec['frequency']);
            $pdo->prepare("UPDATE recurring_expenses SET next_due_date = ?, last_logged_date = ? WHERE id = ?")
                ->execute([$nextDue, $today, $rec['id']]);

            mm_log_event($pdo, 'RECURRING_LOGGED', 'Recurring Bill Logged', "{$user['name']} logged recurring bill '{$rec['title']}' ({$rec['amount']}).", $userId, $user['email']);
            mm_json(['ok' => true]);
        }

        case 'log_all_due': {
            $today = date('Y-m-d');
            $stmt = $pdo->prepare("SELECT * FROM recurring_expenses WHERE user_id = ? AND active = 1 AND next_due_date <= ?");
            $stmt->execute([$userId, $today]);
            $dueList = $stmt->fetchAll();
            $count = 0;
            $nowMs = (int)(microtime(true) * 1000);
            foreach ($dueList as $rec) {
                $expId = mm_uid('exp');
                $pdo->prepare("INSERT INTO expenses (id, user_id, title, amount, category, expense_date, expense_time, payment_method, description, recurring_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
                    ->execute([$expId, $userId, $rec['title'], $rec['amount'], $rec['category'], $today, date('H:i'), $rec['payment_method'], $rec['description'], $rec['id'], $nowMs, $nowMs]);
                $nextDue = mm_advance_due_date($rec['next_due_date'], $rec['frequency']);
                $pdo->prepare("UPDATE recurring_expenses SET next_due_date = ?, last_logged_date = ? WHERE id = ?")
                    ->execute([$nextDue, $today, $rec['id']]);
                $count++;
            }
            if ($count > 0) {
                mm_log_event($pdo, 'RECURRING_BATCH_LOGGED', 'Due Recurring Bills Logged', "{$user['name']} logged {$count} due recurring bill(s).", $userId, $user['email']);
            }
            mm_json(['ok' => true, 'logged' => $count]);
        }

        case 'save_goal': {
            $id     = trim((string)($input['id'] ?? ''));
            $name   = trim((string)($input['name'] ?? ''));
            $target = (float)($input['target_amount'] ?? 0);
            $curr   = (float)($input['current_amount'] ?? 0);
            $tDate  = trim((string)($input['target_date'] ?? ''));
            $color  = trim((string)($input['color'] ?? '#10B981'));
            $nowMs  = (int)(microtime(true) * 1000);

            if ($name === '' || $target <= 0) {
                mm_json(['ok' => false, 'error' => 'Goal name and target amount are required.'], 400);
            }
            if ($id !== '') {
                $pdo->prepare("UPDATE savings_goals SET name=?, target_amount=?, current_amount=?, target_date=?, color=? WHERE id=? AND user_id=?")
                    ->execute([$name, $target, $curr, $tDate ?: null, $color, $id, $userId]);
            } else {
                $id = mm_uid('goal');
                $pdo->prepare("INSERT INTO savings_goals (id, user_id, name, target_amount, current_amount, target_date, color, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
                    ->execute([$id, $userId, $name, $target, $curr, $tDate ?: null, $color, $nowMs]);
                mm_log_event($pdo, 'GOAL_CREATED', 'Savings Goal Created', "{$user['name']} created goal '{$name}' (Target: {$target}).", $userId, $user['email']);
            }
            mm_json(['ok' => true, 'id' => $id]);
        }

        case 'contribute_goal': {
            $id  = trim((string)($input['id'] ?? ''));
            $amt = (float)($input['amount'] ?? 0);
            if ($amt <= 0) mm_json(['ok' => false, 'error' => 'Positive amount required'], 400);
            $pdo->prepare("UPDATE savings_goals SET current_amount = current_amount + ? WHERE id = ? AND user_id = ?")
                ->execute([$amt, $id, $userId]);

            $g = $pdo->prepare("SELECT * FROM savings_goals WHERE id = ? AND user_id = ?");
            $g->execute([$id, $userId]);
            $goal = $g->fetch();
            if ($goal && (float)$goal['current_amount'] >= (float)$goal['target_amount']) {
                mm_log_event($pdo, 'GOAL_COMPLETED', 'Savings Goal Achieved!', "{$user['name']} completed their savings goal '{$goal['name']}'!", $userId, $user['email']);
            }
            mm_json(['ok' => true]);
        }

        case 'delete_goal': {
            $id = trim((string)($input['id'] ?? ''));
            $pdo->prepare("DELETE FROM savings_goals WHERE id = ? AND user_id = ?")->execute([$id, $userId]);
            mm_json(['ok' => true]);
        }

        case 'save_settings': {
            $currency   = trim((string)($input['currency'] ?? 'INR'));
            $theme      = trim((string)($input['theme'] ?? 'light'));
            $dateFormat = trim((string)($input['date_format'] ?? 'DD/MM/YYYY'));
            $budget     = (float)($input['overall_monthly_budget'] ?? 50000);
            $catBudgets = json_encode($input['category_budgets'] ?? []);

            $pdo->prepare("UPDATE user_settings SET currency=?, theme=?, date_format=?, overall_monthly_budget=?, category_budgets=?, updated_at=? WHERE user_id=?")
                ->execute([$currency, $theme, $dateFormat, $budget, $catBudgets, date('Y-m-d H:i:s'), $userId]);
            mm_log_event($pdo, 'SETTINGS_UPDATED', 'Settings Updated', "{$user['name']} updated preferences (Currency: {$currency}, Monthly Budget: {$budget}).", $userId, $user['email']);
            mm_json(['ok' => true]);
        }

        case 'seed_data': {
            $nowMs = (int)(microtime(true) * 1000);
            $samples = [
                ['Artisan Coffee & Croissant', 420, 'Food', 0, '09:15', 'UPI', 'Morning cafe'],
                ['Metro Smart Card Recharge', 800, 'Transportation', 1, '10:30', 'UPI', 'Monthly commute'],
                ['Fresh Groceries & Produce', 2450, 'Food', 2, '18:45', 'Debit Card', 'Weekly market'],
                ['Electricity & Fiber Bill', 3150, 'Bills', 3, '11:20', 'Bank Transfer', 'Home utilities'],
                ['Cloud & AI Productivity Sub', 1650, 'Education', 4, '14:00', 'Credit Card', 'Learning tools'],
                ['Cinema IMAX Tickets', 1100, 'Entertainment', 5, '20:10', 'Credit Card', 'Weekend movie'],
                ['Pharmacy & Vitamins', 680, 'Health', 7, '16:25', 'Cash', 'Wellness'],
                ['Running Shoes', 4299, 'Shopping', 9, '17:50', 'Credit Card', 'Fitness gear'],
                ['Weekend Highway Fuel', 1950, 'Travel', 11, '08:30', 'UPI', 'Road trip'],
                ['Team Lunch', 1480, 'Food', 13, '13:15', 'UPI', 'Lunch'],
            ];
            $stmt = $pdo->prepare("INSERT INTO expenses (id, user_id, title, amount, category, expense_date, expense_time, payment_method, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
            foreach ($samples as $s) {
                $d = date('Y-m-d', strtotime("-{$s[3]} days"));
                $stmt->execute([mm_uid('exp'), $userId, $s[0], $s[1], $s[2], $d, $s[4], $s[5], $s[6], $nowMs, $nowMs]);
            }
            // Add 2 sample goals
            $pdo->prepare("INSERT INTO savings_goals (id, user_id, name, target_amount, current_amount, target_date, color, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
                ->execute([mm_uid('goal'), $userId, 'Emergency Reserve Fund', 100000, 42000, date('Y-m-d', strtotime('+180 days')), '#10B981', $nowMs]);
            $pdo->prepare("INSERT INTO savings_goals (id, user_id, name, target_amount, current_amount, target_date, color, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
                ->execute([mm_uid('goal'), $userId, 'MacBook / Workstation', 150000, 68000, date('Y-m-d', strtotime('+120 days')), '#6366F1', $nowMs]);

            mm_log_event($pdo, 'SAMPLE_DATA_LOADED', 'Sample Data Loaded', "{$user['name']} loaded sample expenses & savings goals.", $userId, $user['email']);
            mm_json(['ok' => true]);
        }

        // ==================== ADMIN ENDPOINTS ====================
        case 'admin_get_users': {
            if (!$isAdmin) mm_json(['ok' => false, 'error' => 'Admin access required'], 403);
            $rows = $pdo->query("
                SELECT u.id, u.name, u.email, u.role, u.status, u.avatar_color, u.last_login, u.created_at,
                       (SELECT COUNT(*) FROM expenses e WHERE e.user_id = u.id) AS expense_count,
                       (SELECT COALESCE(SUM(e.amount), 0) FROM expenses e WHERE e.user_id = u.id) AS expense_total
                FROM users u
                ORDER BY u.id ASC
            ")->fetchAll();
            mm_json(['ok' => true, 'users' => $rows]);
        }

        case 'admin_create_user': {
            if (!$isAdmin) mm_json(['ok' => false, 'error' => 'Admin access required'], 403);
            $name  = trim((string)($input['name'] ?? ''));
            $email = strtolower(trim((string)($input['email'] ?? '')));
            $pass  = (string)($input['password'] ?? '');
            if ($name === '' || !filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($pass) < 6) {
                mm_json(['ok' => false, 'error' => 'Valid name, email, and 6+ char password required.'], 400);
            }
            $exists = $pdo->prepare("SELECT id FROM users WHERE email = ?");
            $exists->execute([$email]);
            if ($exists->fetch()) mm_json(['ok' => false, 'error' => 'Email already exists.'], 400);

            $hash = password_hash($pass, PASSWORD_DEFAULT);
            $pdo->prepare("INSERT INTO users (name, email, password_hash, role, status, avatar_color) VALUES (?, ?, ?, 'user', 'active', '#6366F1')")
                ->execute([$name, $email, $hash]);
            $newId = (int)$pdo->lastInsertId();
            mm_create_default_user_settings($pdo, $newId);
            mm_log_event($pdo, 'ADMIN_USER_CREATED', 'Admin Created User', "Admin created user {$name} ({$email}).", $userId, $user['email']);
            mm_json(['ok' => true]);
        }

        case 'admin_reset_password': {
            if (!$isAdmin) mm_json(['ok' => false, 'error' => 'Admin access required'], 403);
            $targetId = (int)($input['target_user_id'] ?? 0);
            $newPass  = (string)($input['new_password'] ?? '');
            $sendMail = !empty($input['notify_user']);
            if ($targetId <= 0 || strlen($newPass) < 6) {
                mm_json(['ok' => false, 'error' => 'Password must be at least 6 characters.'], 400);
            }
            $tStmt = $pdo->prepare("SELECT id, name, email FROM users WHERE id = ?");
            $tStmt->execute([$targetId]);
            $target = $tStmt->fetch();
            if (!$target) mm_json(['ok' => false, 'error' => 'User not found.'], 404);

            $hash = password_hash($newPass, PASSWORD_DEFAULT);
            $pdo->prepare("UPDATE users SET password_hash = ? WHERE id = ?")->execute([$hash, $targetId]);

            $emailInfo = '';
            if ($sendMail) {
                $html = SmtpMailer::renderEmailTemplate(
                    'Password Reset by Administrator',
                    'Your MoneyManager password has been updated',
                    "<p>Hi <strong>" . mm_h($target['name']) . "</strong>,</p>
                     <p>The MoneyManager administrator has reset your account password.</p>
                     <p><strong>New Temporary Password:</strong> <code style='background:#F1F5F9;padding:4px 8px;border-radius:6px;'>" . mm_h($newPass) . "</code></p>
                     <p>Please sign in and keep your credentials safe.</p>"
                );
                $res = mm_send_smtp_email($pdo, $target['email'], 'Your MoneyManager Password Was Reset', $html);
                $emailInfo = !empty($res['ok']) ? ' (User notified via email)' : ' (Email failed: ' . ($res['error'] ?? '') . ')';
            }

            mm_log_event($pdo, 'ADMIN_PASSWORD_RESET', 'Admin Reset User Password', "Admin reset password for {$target['email']}{$emailInfo}.", $userId, $user['email']);
            mm_json(['ok' => true, 'message' => "Password updated for {$target['email']}{$emailInfo}."]);
        }

        case 'admin_toggle_user': {
            if (!$isAdmin) mm_json(['ok' => false, 'error' => 'Admin access required'], 403);
            $targetId = (int)($input['target_user_id'] ?? 0);
            if ($targetId === $userId) mm_json(['ok' => false, 'error' => 'Cannot suspend yourself.'], 400);
            $pdo->prepare("UPDATE users SET status = CASE WHEN status = 'active' THEN 'suspended' ELSE 'active' END WHERE id = ?")
                ->execute([$targetId]);
            mm_log_event($pdo, 'ADMIN_USER_STATUS', 'User Status Toggled', "Admin toggled status for user ID {$targetId}.", $userId, $user['email']);
            mm_json(['ok' => true]);
        }

        case 'admin_delete_user': {
            if (!$isAdmin) mm_json(['ok' => false, 'error' => 'Admin access required'], 403);
            $targetId = (int)($input['target_user_id'] ?? 0);
            if ($targetId === $userId) mm_json(['ok' => false, 'error' => 'Cannot delete the primary admin account.'], 400);
            $pdo->prepare("DELETE FROM expenses WHERE user_id = ?")->execute([$targetId]);
            $pdo->prepare("DELETE FROM recurring_expenses WHERE user_id = ?")->execute([$targetId]);
            $pdo->prepare("DELETE FROM savings_goals WHERE user_id = ?")->execute([$targetId]);
            $pdo->prepare("DELETE FROM user_settings WHERE user_id = ?")->execute([$targetId]);
            $pdo->prepare("DELETE FROM users WHERE id = ?")->execute([$targetId]);
            mm_log_event($pdo, 'ADMIN_USER_DELETED', 'User Deleted', "Admin deleted user ID {$targetId} and all associated records.", $userId, $user['email']);
            mm_json(['ok' => true]);
        }

        case 'admin_get_smtp': {
            if (!$isAdmin) mm_json(['ok' => false, 'error' => 'Admin access required'], 403);
            $smtp = mm_get_smtp_settings($pdo);
            $smtp['has_password'] = !empty($smtp['password']);
            $smtp['password'] = ''; // Never leak raw password to browser
            mm_json(['ok' => true, 'smtp' => $smtp]);
        }

        case 'admin_save_smtp': {
            if (!$isAdmin) mm_json(['ok' => false, 'error' => 'Admin access required'], 403);
            $enabled = !empty($input['enabled']) ? 1 : 0;
            $host    = trim((string)($input['host'] ?? ''));
            $port    = (int)($input['port'] ?? 587);
            $enc     = trim((string)($input['encryption'] ?? 'tls'));
            $uname   = trim((string)($input['username'] ?? ''));
            $pass    = (string)($input['password'] ?? '');
            $fromE   = trim((string)($input['from_email'] ?? $uname));
            $fromN   = trim((string)($input['from_name'] ?? 'MoneyManager'));
            $admE    = trim((string)($input['admin_email'] ?? $user['email']));
            $notify  = !empty($input['notify_all_events']) ? 1 : 0;

            if ($pass !== '') {
                $pdo->prepare("UPDATE smtp_settings SET enabled=?, host=?, port=?, encryption=?, username=?, password=?, from_email=?, from_name=?, admin_email=?, notify_all_events=?, updated_at=? WHERE id=1")
                    ->execute([$enabled, $host, $port, $enc, $uname, $pass, $fromE, $fromN, $admE, $notify, date('Y-m-d H:i:s')]);
            } else {
                $pdo->prepare("UPDATE smtp_settings SET enabled=?, host=?, port=?, encryption=?, username=?, from_email=?, from_name=?, admin_email=?, notify_all_events=?, updated_at=? WHERE id=1")
                    ->execute([$enabled, $host, $port, $enc, $uname, $fromE, $fromN, $admE, $notify, date('Y-m-d H:i:s')]);
            }

            mm_log_event($pdo, 'ADMIN_SMTP_UPDATED', 'SMTP Settings Updated', "SMTP Host: {$host}:{$port} ({$enc}), Enabled: {$enabled}, Notify All: {$notify}.", $userId, $user['email']);
            mm_json(['ok' => true]);
        }

        case 'admin_test_smtp': {
            if (!$isAdmin) mm_json(['ok' => false, 'error' => 'Admin access required'], 403);
            $to = trim((string)($input['test_email'] ?? $user['email']));
            $smtp = mm_get_smtp_settings($pdo);
            $mailer = new SmtpMailer($smtp);
            $html = SmtpMailer::renderEmailTemplate(
                'SMTP Test Successful',
                'MoneyManager Email Delivery Verified',
                "<p>Congratulations! Your MoneyManager SMTP configuration is working properly.</p>
                 <p>Users can now receive <strong>Forgot Password</strong> emails and you will receive <strong>Admin Event Notifications</strong>.</p>"
            );
            $res = $mailer->send($to, '[MoneyManager] SMTP Test Email', $html);
            if (!empty($res['ok'])) {
                mm_json(['ok' => true, 'message' => "Test email sent successfully to {$to}!"]);
            } else {
                mm_json(['ok' => false, 'error' => $res['error'] ?? 'Failed to send test email.', 'debug' => $mailer->getDebugLog()], 400);
            }
        }

        case 'admin_get_events': {
            if (!$isAdmin) mm_json(['ok' => false, 'error' => 'Admin access required'], 403);
            $limit = min(200, max(10, (int)($_GET['limit'] ?? 80)));
            $stmt = $pdo->prepare("SELECT * FROM event_logs ORDER BY id DESC LIMIT ?");
            $stmt->bindValue(1, $limit, PDO::PARAM_INT);
            $stmt->execute();
            mm_json(['ok' => true, 'events' => $stmt->fetchAll()]);
        }

        // ==================== FRONTEND DATABASE MANAGER ====================
        case 'admin_db_tables': {
            if (!$isAdmin) mm_json(['ok' => false, 'error' => 'Admin access required'], 403);
            $tables = mm_db_list_tables($pdo);
            $info = [];
            foreach ($tables as $t) {
                $cnt = (int)$pdo->query("SELECT COUNT(*) FROM `{$t}`")->fetchColumn();
                $info[] = ['name' => $t, 'rows' => $cnt];
            }
            mm_json(['ok' => true, 'driver' => mm_db_driver(), 'tables' => $info]);
        }

        case 'admin_db_browse': {
            if (!$isAdmin) mm_json(['ok' => false, 'error' => 'Admin access required'], 403);
            $table = trim((string)($_GET['table'] ?? 'users'));
            $cols = mm_db_get_columns($pdo, $table);
            $page = max(1, (int)($_GET['page'] ?? 1));
            $perPage = 25;
            $offset = ($page - 1) * $perPage;
            $total = (int)$pdo->query("SELECT COUNT(*) FROM `{$table}`")->fetchColumn();

            $stmt = $pdo->prepare("SELECT * FROM `{$table}` LIMIT ? OFFSET ?");
            $stmt->bindValue(1, $perPage, PDO::PARAM_INT);
            $stmt->bindValue(2, $offset, PDO::PARAM_INT);
            $stmt->execute();
            $rows = $stmt->fetchAll();

            // Mask sensitive password hashes in display if desired? Actually admin controls whole DB, so show truncated or full
            mm_json([
                'ok' => true,
                'table' => $table,
                'columns' => $cols,
                'rows' => $rows,
                'total' => $total,
                'page' => $page,
                'per_page' => $perPage,
            ]);
        }

        case 'admin_db_save_row': {
            if (!$isAdmin) mm_json(['ok' => false, 'error' => 'Admin access required'], 403);
            $table = trim((string)($input['table'] ?? ''));
            $row   = $input['row'] ?? [];
            $pkCol = trim((string)($input['pk_col'] ?? ''));
            $pkVal = $input['pk_val'] ?? null;

            $cols = mm_db_get_columns($pdo, $table);
            $validCols = array_column($cols, 'name');

            $filtered = [];
            foreach ($row as $k => $v) {
                if (in_array($k, $validCols, true)) {
                    $filtered[$k] = ($v === '') ? null : $v;
                }
            }

            if ($pkCol !== '' && $pkVal !== null && $pkVal !== '') {
                $sets = [];
                $vals = [];
                foreach ($filtered as $k => $v) {
                    if ($k === $pkCol) continue;
                    $sets[] = "`{$k}` = ?";
                    $vals[] = $v;
                }
                $vals[] = $pkVal;
                $sql = "UPDATE `{$table}` SET " . implode(', ', $sets) . " WHERE `{$pkCol}` = ?";
                $pdo->prepare($sql)->execute($vals);
            } else {
                $keys = array_map(fn($k) => "`{$k}`", array_keys($filtered));
                $placeholders = array_fill(0, count($filtered), '?');
                $sql = "INSERT INTO `{$table}` (" . implode(', ', $keys) . ") VALUES (" . implode(', ', $placeholders) . ")";
                $pdo->prepare($sql)->execute(array_values($filtered));
            }
            mm_log_event($pdo, 'ADMIN_DB_EDIT', 'Database Row Modified', "Admin modified table `{$table}` from Frontend DB Manager.", $userId, $user['email']);
            mm_json(['ok' => true]);
        }

        case 'admin_db_delete_row': {
            if (!$isAdmin) mm_json(['ok' => false, 'error' => 'Admin access required'], 403);
            $table = trim((string)($input['table'] ?? ''));
            $pkCol = trim((string)($input['pk_col'] ?? ''));
            $pkVal = $input['pk_val'] ?? null;
            mm_db_get_columns($pdo, $table); // validates table name
            if (!preg_match('/^[a-zA-Z0-9_]+$/', $pkCol)) {
                mm_json(['ok' => false, 'error' => 'Invalid primary key column'], 400);
            }
            $pdo->prepare("DELETE FROM `{$table}` WHERE `{$pkCol}` = ?")->execute([$pkVal]);
            mm_log_event($pdo, 'ADMIN_DB_DELETE', 'Database Row Deleted', "Admin deleted row ({$pkCol}={$pkVal}) from `{$table}`.", $userId, $user['email']);
            mm_json(['ok' => true]);
        }

        case 'admin_db_query': {
            if (!$isAdmin) mm_json(['ok' => false, 'error' => 'Admin access required'], 403);
            $sql = trim((string)($input['sql'] ?? ''));
            if ($sql === '') mm_json(['ok' => false, 'error' => 'SQL query is empty'], 400);

            $isSelect = preg_match('/^\s*(SELECT|PRAGMA|SHOW|DESCRIBE|EXPLAIN)\b/i', $sql);
            if ($isSelect) {
                $stmt = $pdo->query($sql);
                $rows = $stmt->fetchAll();
                mm_json(['ok' => true, 'type' => 'select', 'rows' => $rows, 'count' => count($rows)]);
            } else {
                $affected = $pdo->exec($sql);
                mm_log_event($pdo, 'ADMIN_DB_SQL', 'Custom SQL Executed', "Admin executed SQL: " . substr($sql, 0, 200), $userId, $user['email']);
                mm_json(['ok' => true, 'type' => 'exec', 'affected' => $affected]);
            }
        }

        case 'admin_db_export': {
            if (!$isAdmin) mm_json(['ok' => false, 'error' => 'Admin access required'], 403);
            $tables = mm_db_list_tables($pdo);
            $dump = [
                'app' => 'MoneyManager',
                'exported_at' => date('c'),
                'driver' => mm_db_driver(),
                'tables' => [],
            ];
            foreach ($tables as $t) {
                $dump['tables'][$t] = $pdo->query("SELECT * FROM `{$t}`")->fetchAll();
            }
            mm_log_event($pdo, 'ADMIN_DB_EXPORT', 'Full Database Exported', "Admin exported full database backup.", $userId, $user['email']);
            header('Content-Type: application/json');
            header('Content-Disposition: attachment; filename="moneymanager-db-backup-' . date('Y-m-d') . '.json"');
            echo json_encode($dump, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
            exit;
        }

        default:
            mm_json(['ok' => false, 'error' => 'Unknown API action'], 404);
    }
} catch (Throwable $e) {
    mm_json(['ok' => false, 'error' => $e->getMessage()], 500);
}
