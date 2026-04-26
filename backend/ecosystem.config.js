module.exports = {
  apps: [
    {
      // Main server — handles desktop sync push/pull + admin
      name: 'restaurant-vps',
      script: 'server.js',
      cwd: '/var/www/restaurant-pos/backend',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '300M',
      env: {
        NODE_ENV: 'production',
        PORT: 5000,
      },
    },
    {
      // Tenant server — handles multi-tenant web access via subdomains
      name: 'restaurant-tenant',
      script: 'server-tenant.js',
      cwd: '/var/www/restaurant-pos/backend',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '300M',
      env: {
        NODE_ENV: 'production',
        TENANT_PORT: 5001,
      },
    },
  ],
};
