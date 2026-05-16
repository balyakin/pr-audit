import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export interface ExecResult {
  stdout: string;
  stderr: string;
}

export async function execReadOnly(command: string, args: string[], cwd = process.cwd()): Promise<ExecResult> {
  try {
    const result = await execFileAsync(command, args, {
      cwd,
      maxBuffer: 1024 * 1024 * 80,
      windowsHide: true
    });
    return {
      stdout: result.stdout,
      stderr: result.stderr
    };
  } catch (error) {
    const nodeError = error as NodeJS.ErrnoException & { stdout?: string; stderr?: string };
    const stderr = nodeError.stderr ? String(nodeError.stderr).trim() : nodeError.message;
    throw new Error(`${command} ${args.join(" ")} failed: ${stderr}`);
  }
}
