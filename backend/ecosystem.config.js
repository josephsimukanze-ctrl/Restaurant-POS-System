module.exports = {
  apps: [
    {
      name: 'restaurant-tenant',
      script: 'server-tenant.js',
      cwd: '/var/www/restaurant-pos/backend',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '300M',
      env: {
        NODE_ENV: 'production',
        TENANT_PORT: 5002,
      },
    },
  ],
};
