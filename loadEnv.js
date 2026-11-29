// Loads the .env file at the project root (copy .env.example to .env). ONETECH_ENV_FILE picks a
// different file. Real environment variables win over the file.
const fs = require('fs');
const path = require('path');

const file = path.resolve(__dirname, process.env.ONETECH_ENV_FILE || '.env');

if (fs.existsSync(file)) {
  require('dotenv').config({ path: file, quiet: true });
} else {
  console.warn(`No ${path.basename(file)} found, using environment variables only`);
}
