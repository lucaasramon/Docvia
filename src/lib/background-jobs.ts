/**
 * Gerações em segundo plano acompanhadas por este navegador (guardadas no localStorage),
 * para avisar quando terminam mesmo que a pessoa esteja em outra tela.
 */
export type WatchedJob = { id: string; documentId: string; label: string };

const KEY = "fiepdocs:bpmn-jobs";
export const JOBS_EVENT = "fiepdocs:jobs-changed";

export function readWatchedJobs(): WatchedJob[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((j) => j && typeof j.id === "string").slice(0, 10) : [];
  } catch {
    return [];
  }
}

function write(jobs: WatchedJob[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(jobs));
    window.dispatchEvent(new Event(JOBS_EVENT));
  } catch {
    /* navegador sem localStorage: só não avisa fora da tela */
  }
}

export function watchJob(job: WatchedJob) {
  write([job, ...readWatchedJobs().filter((j) => j.id !== job.id)]);
}

export function unwatchJob(id: string) {
  write(readWatchedJobs().filter((j) => j.id !== id));
}
