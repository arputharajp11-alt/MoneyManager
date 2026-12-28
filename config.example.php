<?php
/**
 * MoneyManager Configuration Template
 * Copy to config.php or run install.php in your browser for 1-click setup.
 */
return [
    'db_driver' => 'mysql', // 'mysql' (recommended for InfinityFree) or 'sqlite'
    'sqlite_path' => __DIR__ . '/db/moneymanager.sqlite',

    // MySQL Settings (used when db_driver === 'mysql')
    // On InfinityFree, use the MySQL Hostname from VistaPanel (e.g. sqlXXX.infinityfree.com)
    'mysql_host' => 'localhost',
    'mysql_port' => '3306',
    'mysql_db'   => 'moneymanager',
    'mysql_user' => 'root',
    'mysql_pass' => '',

    // App Settings
    'app_name'   => 'MoneyManager',
    'app_url'    => 'https://managemoney.my-board.org',
];
