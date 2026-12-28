<?php
/**
 * Database Connection & Schema Manager (Supports SQLite & MySQL)
 */

function mm_config_path(): string {
    return dirname(__DIR__) . '/config.php';
}

function mm_is_installed(): bool {
    return file_exists(mm_config_path());
}

function mm_get_config(): array {
    static $cfg = null;
    if ($cfg !== null) return $cfg;
    $path = mm_config_path();
    if (!file_exists($path)) {
        return [];
    }
    $cfg = require $path;
    return is_array($cfg) ? $cfg : [];
}

function mm_get_db(?array $overrideConfig = null): PDO {
    static $pdo = null;
    if ($pdo !== null && $overrideConfig === null) {
        return $pdo;
    }

    $cfg = $overrideConfig ?? mm_get_config();
    $driver = $cfg['db_driver'] ?? 'sqlite';

    if ($driver === 'mysql') {
        $host = $cfg['mysql_host'] ?? 'localhost';
        $port = $cfg['mysql_port'] ?? '3306';
        $db   = $cfg['mysql_db'] ?? 'moneymanager';
        $user = $cfg['mysql_user'] ?? 'root';
        $pass = $cfg['mysql_pass'] ?? '';
        $dsn  = "mysql:host={$host};port={$port};dbname={$db};charset=utf8mb4";
        $conn = new PDO($dsn, $user, $pass, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
    } else {
        $sqlitePath = $cfg['sqlite_path'] ?? (dirname(__DIR__) . '/db/moneymanager.sqlite');
        $dir = dirname($sqlitePath);
        if (!is_dir($dir)) {
            @mkdir($dir, 0755, true);
        }
        $conn = new PDO("sqlite:" . $sqlitePath, null, null, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        ]);
        $conn->exec('PRAGMA foreign_keys = ON;');
        try {
            $conn->exec('PRAGMA journal_mode = WAL;');
        } catch (Throwable $e) {
            // Shared/network filesystems (e.g. free hosting) may not support WAL mode
        }
    }

    if ($overrideConfig === null) {
        $pdo = $conn;
    }
    return $conn;
}

function mm_init_schema(PDO $pdo, string $driver): void {
    $isMysql = ($driver === 'mysql');
    $autoInc = $isMysql ? 'INT AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
    $textLong = $isMysql ? 'LONGTEXT' : 'TEXT';
    $boolType = $isMysql ? 'TINYINT(1)' : 'INTEGER';

    $queries = [
        "CREATE TABLE IF NOT EXISTS users (
            id {$autoInc},
            name VARCHAR(120) NOT NULL,
            email VARCHAR(190) NOT NULL UNIQUE,
            password_hash VARCHAR(255) NOT NULL,
            role VARCHAR(20) NOT NULL DEFAULT 'user',
            status VARCHAR(20) NOT NULL DEFAULT 'active',
            avatar_color VARCHAR(20) NOT NULL DEFAULT '#10B981',
            last_login DATETIME NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        )",

        "CREATE TABLE IF NOT EXISTS user_settings (
            user_id INT NOT NULL PRIMARY KEY,
            currency VARCHAR(10) NOT NULL DEFAULT 'INR',
            theme VARCHAR(20) NOT NULL DEFAULT 'light',
            date_format VARCHAR(20) NOT NULL DEFAULT 'DD/MM/YYYY',
            overall_monthly_budget DECIMAL(14,2) NOT NULL DEFAULT 50000.00,
            category_budgets {$textLong} NULL,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        )",

        "CREATE TABLE IF NOT EXISTS expenses (
            id VARCHAR(64) NOT NULL PRIMARY KEY,
            user_id INT NOT NULL,
            title VARCHAR(200) NOT NULL,
            amount DECIMAL(14,2) NOT NULL,
            category VARCHAR(60) NOT NULL,
            expense_date VARCHAR(20) NOT NULL,
            expense_time VARCHAR(10) NOT NULL DEFAULT '12:00',
            payment_method VARCHAR(50) NOT NULL DEFAULT 'UPI',
            description TEXT NULL,
            receipt_image {$textLong} NULL,
            recurring_id VARCHAR(64) NULL,
            created_at BIGINT NOT NULL,
            updated_at BIGINT NOT NULL
        )",

        "CREATE TABLE IF NOT EXISTS recurring_expenses (
            id VARCHAR(64) NOT NULL PRIMARY KEY,
            user_id INT NOT NULL,
            title VARCHAR(200) NOT NULL,
            amount DECIMAL(14,2) NOT NULL,
            category VARCHAR(60) NOT NULL,
            payment_method VARCHAR(50) NOT NULL DEFAULT 'UPI',
            frequency VARCHAR(20) NOT NULL DEFAULT 'monthly',
            next_due_date VARCHAR(20) NOT NULL,
            active {$boolType} NOT NULL DEFAULT 1,
            description TEXT NULL,
            last_logged_date VARCHAR(20) NULL,
            created_at BIGINT NOT NULL
        )",

        "CREATE TABLE IF NOT EXISTS savings_goals (
            id VARCHAR(64) NOT NULL PRIMARY KEY,
            user_id INT NOT NULL,
            name VARCHAR(160) NOT NULL,
            target_amount DECIMAL(14,2) NOT NULL,
            current_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
            target_date VARCHAR(20) NULL,
            color VARCHAR(20) NOT NULL DEFAULT '#10B981',
            created_at BIGINT NOT NULL
        )",

        "CREATE TABLE IF NOT EXISTS smtp_settings (
            id INT NOT NULL PRIMARY KEY,
            enabled {$boolType} NOT NULL DEFAULT 0,
            host VARCHAR(190) NOT NULL DEFAULT '',
            port INT NOT NULL DEFAULT 587,
            encryption VARCHAR(20) NOT NULL DEFAULT 'tls',
            username VARCHAR(190) NOT NULL DEFAULT '',
            password VARCHAR(255) NOT NULL DEFAULT '',
            from_email VARCHAR(190) NOT NULL DEFAULT '',
            from_name VARCHAR(120) NOT NULL DEFAULT 'MoneyManager',
            admin_email VARCHAR(190) NOT NULL DEFAULT '',
            notify_all_events {$boolType} NOT NULL DEFAULT 1,
            updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        )",

        "CREATE TABLE IF NOT EXISTS password_resets (
            id {$autoInc},
            user_id INT NOT NULL,
            email VARCHAR(190) NOT NULL,
            token VARCHAR(128) NOT NULL UNIQUE,
            expires_at DATETIME NOT NULL,
            used {$boolType} NOT NULL DEFAULT 0,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        )",

        "CREATE TABLE IF NOT EXISTS event_logs (
            id {$autoInc},
            user_id INT NULL,
            user_email VARCHAR(190) NULL,
            event_type VARCHAR(80) NOT NULL,
            title VARCHAR(200) NOT NULL,
            details TEXT NULL,
            ip_address VARCHAR(64) NULL,
            email_sent {$boolType} NOT NULL DEFAULT 0,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        )"
    ];

    foreach ($queries as $sql) {
        $pdo->exec($sql);
    }

    // Seed default smtp_settings row if missing
    $stmt = $pdo->query("SELECT COUNT(*) AS cnt FROM smtp_settings");
    if ((int)$stmt->fetch()['cnt'] === 0) {
        $pdo->exec("INSERT INTO smtp_settings (id, enabled, host, port, encryption, from_name, notify_all_events) VALUES (1, 0, 'smtp.gmail.com', 587, 'tls', 'MoneyManager', 1)");
    }
}

function mm_db_driver(): string {
    $cfg = mm_get_config();
    return $cfg['db_driver'] ?? 'sqlite';
}

function mm_db_list_tables(PDO $pdo): array {
    $driver = mm_db_driver();
    if ($driver === 'mysql') {
        $rows = $pdo->query("SHOW TABLES")->fetchAll(PDO::FETCH_NUM);
        return array_map(fn($r) => $r[0], $rows);
    }
    $rows = $pdo->query("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")->fetchAll(PDO::FETCH_NUM);
    return array_map(fn($r) => $r[0], $rows);
}

function mm_db_get_columns(PDO $pdo, string $table): array {
    if (!preg_match('/^[a-zA-Z0-9_]+$/', $table)) {
        throw new InvalidArgumentException('Invalid table name');
    }
    $driver = mm_db_driver();
    if ($driver === 'mysql') {
        $rows = $pdo->query("DESCRIBE `{$table}`")->fetchAll();
        return array_map(fn($r) => [
            'name' => $r['Field'],
            'type' => $r['Type'],
            'pk'   => ($r['Key'] === 'PRI'),
            'null' => ($r['Null'] === 'YES'),
        ], $rows);
    }
    $rows = $pdo->query("PRAGMA table_info(`{$table}`)")->fetchAll();
    return array_map(fn($r) => [
        'name' => $r['name'],
        'type' => $r['type'],
        'pk'   => ((int)$r['pk'] > 0),
        'null' => ((int)$r['notnull'] === 0),
    ], $rows);
}
