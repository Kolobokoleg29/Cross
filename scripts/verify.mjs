import { spawnSync } from 'node:child_process';

const checks = [
    ['unit and integration tests', ['test']],
    ['production level validation', ['run', 'validate:levels']],
    ['pilot rights/editorial audit', ['run', 'audit:pilot']],
    ['all platform production builds', ['run', 'build:all']],
    ['production fixture/legacy/secret/budget scan', ['run', 'scan:production']],
];
for (const [label, args] of checks) {
    console.log(`\n=== ${label}: npm ${args.join(' ')} ===`);
    const result = spawnSync('npm', args, { stdio: 'inherit', shell: process.platform === 'win32', env: process.env });
    if (result.error) throw result.error;
    if (result.status !== 0) {
        console.error(`verify stopped: ${label} exited ${result.status ?? result.signal}`);
        process.exit(result.status ?? 1);
    }
}
console.log('\nverify: PASS (all sequential checks completed)');
