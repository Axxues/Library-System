'use strict';
function adminConfig(env = process.env) {
  return {
    host: env.DB_HOST || '127.0.0.1',
    port: Number(env.DB_PORT || 3306),
    user: env.DB_ADMIN_USER ?? env.DB_USER ?? 'root',
    password: env.DB_ADMIN_PASSWORD ?? env.DB_PASSWORD ?? '',
  };
}

module.exports = { adminConfig };
