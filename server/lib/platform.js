import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

const platform = process.platform;

/**
 * Get list of listening TCP ports
 * @returns {Promise<number[]>} Array of port numbers
 */
export async function getListeningPorts() {
  const ports = new Set();

  if (platform === 'darwin') {
    // macOS: use lsof
    const { stdout } = await execAsync('lsof -iTCP -sTCP:LISTEN -n -P').catch(() => ({ stdout: '' }));
    const lines = stdout.split('\n').slice(1); // Skip header
    for (const line of lines) {
      const match = line.match(/:(\d+)\s+\(LISTEN\)/);
      if (match) {
        ports.add(parseInt(match[1], 10));
      }
    }
  } else if (platform === 'linux') {
    // Linux: use ss
    const { stdout } = await execAsync('ss -lntp').catch(() => ({ stdout: '' }));
    const lines = stdout.split('\n').slice(1); // Skip header
    for (const line of lines) {
      const match = line.match(/:(\d+)\s/);
      if (match) {
        ports.add(parseInt(match[1], 10));
      }
    }
  } else if (platform === 'win32') {
    // Windows: use netstat -ano
    const { stdout } = await execAsync('netstat -ano').catch(() => ({ stdout: '' }));
    const lines = stdout.split('\n');
    for (const line of lines) {
      if (line.includes('LISTENING')) {
        // Windows netstat format: TCP  0.0.0.0:PORT  0.0.0.0:0  LISTENING  PID
        const match = line.match(/:([0-9]+)\s/);
        if (match) {
          ports.add(parseInt(match[1], 10));
        }
      }
    }
  } else {
    // Other Unix: try netstat
    const { stdout } = await execAsync('netstat -an').catch(() => ({ stdout: '' }));
    const lines = stdout.split('\n');
    for (const line of lines) {
      if (line.includes('LISTEN')) {
        const match = line.match(/:(\d+)\s/);
        if (match) {
          ports.add(parseInt(match[1], 10));
        }
      }
    }
  }

  return Array.from(ports).sort((a, b) => a - b);
}

/**
 * Check if a specific port is in use
 * @param {number} port Port to check
 * @returns {Promise<boolean>} True if port is in use
 */
export async function isPortInUse(port) {
  const ports = await getListeningPorts();
  return ports.includes(port);
}

/**
 * Find available ports in a range
 * @param {number} start Start of range
 * @param {number} end End of range
 * @param {number} count Number of ports to find
 * @returns {Promise<number[]>} Available ports
 */
export async function findAvailablePorts(start, end, count = 1) {
  const usedPorts = await getListeningPorts();
  const available = [];

  for (let port = start; port <= end && available.length < count; port++) {
    if (!usedPorts.includes(port)) {
      available.push(port);
    }
  }

  return available;
}

export { platform };
