module.exports = {
  apps: [
    {
      name: "ec-pipeline",
      script: "node_modules/next/dist/bin/next",
      args: "dev",
      cwd: "C:/Users/Lenovo/ec-pipeline",
      env: {
        NODE_ENV: "development",
        PORT: 3000,
      },
    },
  ],
};
