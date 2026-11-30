import { execFileSync } from 'node:child_process';

/**
 * Testcontainers ignores Docker contexts, which OrbStack and Colima rely on: point it at the
 * current context's socket. Inside the Docker VM, the socket is at the usual place.
 */
export function useCurrentDockerContext(): void {
	process.env.DOCKER_HOST ??= execFileSync(
		'docker',
		['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}'],
		{ encoding: 'utf8' }
	).trim();
	process.env.TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE ??= '/var/run/docker.sock';
}
