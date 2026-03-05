/**
 * Cross-platform process utilities
 *
 * Provides platform-agnostic wrappers for checking process status,
 * getting process stats, and terminating processes.
 * Works on macOS, Linux, and Windows.
 */
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);
const isWindows = process.platform === 'win32';

/**
 * Check if a process is running by PID
 * @param {number} pid - Process ID
 * @returns {Promise<boolean>} True if the process is alive
 */
export async function isPidAlive(pid) {
  const safePid = parseInt(pid, 10);
  if (isNaN(safePid) || safePid <= 0) return false;

  if (isWindows) {
    // tasklist filters by PID; exits 0 even if not found, so check output
    const result = await execAsync(
      `tasklist /FI "PID eq ${safePid}" /NH /FO CSV`
    ).catch(() => ({ stdout: '' }));
    // If the process exists, we get a CSV line with the PID in it
    return result.stdout.includes(`"${safePid}"`);
  }

  // Unix: ps -p <pid>
  const result = await execAsync(`ps -p ${safePid} -o pid=`).catch(() => ({ stdout: '' }));
  return result.stdout.trim() !== '';
}

/**
 * Get process stats (CPU, memory) for a PID
 * @param {number} pid - Process ID
 * @returns {Promise<{active: boolean, pid: number, cpu: number, memoryKb: number, memoryMb: number, state: string}>}
 */
export async function getProcessStats(pid) {
  const safePid = parseInt(pid, 10);
  if (isNaN(safePid) || safePid <= 0) {
    return { active: false, pid, cpu: 0, memoryKb: 0, memoryMb: 0, state: 'invalid' };
  }

  if (isWindows) {
    // Use PowerShell Get-Process for CPU and memory info
    const cmd = `powershell -NoProfile -Command "try { $p = Get-Process -Id ${safePid} -ErrorAction Stop; Write-Output ('{0} {1} {2}' -f $p.Id, [math]::Round($p.WorkingSet64/1024), $p.Responding) } catch { Write-Output '' }"`;
    const result = await execAsync(cmd).catch(() => ({ stdout: '' }));
    const line = result.stdout.trim();

    if (!line) {
      return { active: false, pid: safePid, cpu: 0, memoryKb: 0, memoryMb: 0, state: 'dead' };
    }

    const parts = line.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      const memoryKb = parseInt(parts[1], 10) || 0;
      return {
        active: true,
        pid: safePid,
        cpu: 0, // CPU % is not easily available in a single snapshot on Windows
        memoryKb,
        memoryMb: Math.round(memoryKb / 1024 * 10) / 10,
        state: parts[2] === 'True' ? 'running' : 'not-responding'
      };
    }

    return { active: true, pid: safePid, cpu: 0, memoryKb: 0, memoryMb: 0, state: 'unknown' };
  }

  // Unix: ps -p <pid> -o pid=,pcpu=,rss=,state=
  const result = await execAsync(`ps -p ${safePid} -o pid=,pcpu=,rss=,state=`).catch(() => ({ stdout: '' }));
  const line = result.stdout.trim();

  if (!line) {
    return { active: false, pid: safePid, cpu: 0, memoryKb: 0, memoryMb: 0, state: 'dead' };
  }

  const parts = line.split(/\s+/).filter(Boolean);
  if (parts.length >= 3) {
    const memoryKb = parseInt(parts[2], 10) || 0;
    return {
      active: true,
      pid: parseInt(parts[0], 10),
      cpu: parseFloat(parts[1]) || 0,
      memoryKb,
      memoryMb: Math.round(memoryKb / 1024 * 10) / 10,
      state: parts[3] || 'unknown'
    };
  }

  return { active: true, pid: safePid, cpu: 0, memoryKb: 0, memoryMb: 0, state: 'unknown' };
}

/**
 * Gracefully terminate a process, then force-kill after timeout.
 * On Windows, process.kill('SIGTERM') calls TerminateProcess() which is
 * already a hard kill — there's no graceful/force distinction.
 * We still implement the pattern for cross-platform API consistency.
 *
 * @param {import('child_process').ChildProcess} childProcess - The process to kill
 * @param {number} [timeoutMs=5000] - Grace period before SIGKILL (Unix only)
 * @returns {Promise<void>}
 */
export function terminateProcess(childProcess, timeoutMs = 5000) {
  if (!childProcess || typeof childProcess.kill !== 'function') return;

  try {
    childProcess.kill('SIGTERM');
  } catch {
    // Process may have already exited
  }

  if (!isWindows) {
    // On Unix, follow up with SIGKILL after timeout
    return new Promise(resolve => {
      const timer = setTimeout(() => {
        try {
          childProcess.kill('SIGKILL');
        } catch {
          // Already dead
        }
        resolve();
      }, timeoutMs);
      // Don't keep the process alive just for this timer
      timer.unref?.();
    });
  }
}

/**
 * Force-kill a process immediately.
 * @param {import('child_process').ChildProcess} childProcess - The process to kill
 */
export function forceKillProcess(childProcess) {
  if (!childProcess || typeof childProcess.kill !== 'function') return;
  try {
    if (isWindows) {
      childProcess.kill(); // TerminateProcess on Windows
    } else {
      childProcess.kill('SIGKILL');
    }
  } catch {
    // Already dead
  }
}

/**
 * Kill a process by PID using OS commands.
 * Useful when you only have the PID, not the ChildProcess handle.
 * @param {number} pid - Process ID
 * @param {boolean} [force=false] - Force kill (SIGKILL / taskkill /F)
 * @returns {Promise<boolean>} True if the kill command succeeded
 */
export async function killByPid(pid, force = false) {
  const safePid = parseInt(pid, 10);
  if (isNaN(safePid) || safePid <= 0) return false;

  try {
    if (isWindows) {
      await execAsync(`taskkill /PID ${safePid}${force ? ' /F' : ''} /T`);
    } else {
      await execAsync(`kill ${force ? '-9' : '-15'} ${safePid}`);
    }
    return true;
  } catch {
    return false;
  }
}
