// npm run party: runs the game on this computer for everyone on the same Wi-Fi.
import { spawn } from 'node:child_process';
import { networkInterfaces } from 'node:os';
const ip = Object.values(networkInterfaces()).flat().find((n) => n.family === 'IPv4' && !n.internal)?.address || 'localhost';
console.log(`\n  Open this on the TV:  http://${ip}:1003/tv\n  Phones must be on the same Wi-Fi.\n`);
spawn('npx', ['wrangler', 'dev', '--var', 'HOME:'], { stdio: 'inherit', shell: process.platform === 'win32' });
