// Folds the working tree into the release commit at HEAD and moves its tag along, for the
// rounds of fixes between tagging a release and pushing it:
//
//   npm run amend-release
//   npm run amend-release -- --message-file path/to/message.txt
//
// Stages every change, amends HEAD (keeping its message unless a file gives a new one), and
// re-creates HEAD's version tag on the new commit with the tag's own message. It refuses when
// HEAD carries no version tag, or when the tag is already on the remote: moving a pushed tag
// would rewrite a release others may have fetched, and the store may already have it.
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const REMOTE = 'origin';

function git(...args) {
    return execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
}

function fail(message) {
    console.error(message);
    process.exit(1);
}

/** The value after `--message-file`, if given. */
function messageFile() {
    const index = process.argv.indexOf('--message-file');
    if (index < 0) {
        return undefined;
    }
    const path = process.argv[index + 1];
    if (!path) {
        fail('--message-file needs a path.');
    }
    return resolve(process.cwd(), path);
}

const [tag] = git('tag', '--points-at', 'HEAD', '--sort=-v:refname', '--list', 'v*.*.*')
    .split('\n')
    .filter(Boolean);
if (!tag) {
    fail('HEAD carries no version tag (v*.*.*); there is no release commit to amend.');
}
if (git('cat-file', '-t', tag) !== 'tag') {
    fail(`${tag} is a lightweight tag; this script keeps release tags annotated.`);
}

try {
    if (git('ls-remote', '--tags', REMOTE, `refs/tags/${tag}`)) {
        fail(`${tag} is already on ${REMOTE}; make a new release instead of moving it.`);
    }
} catch (_) {
    console.warn(`Could not reach ${REMOTE} to check whether ${tag} was pushed; going on.`);
}

const tagMessage = git('tag', '--list', '--format=%(contents)', tag);
const message = messageFile();

git('add', '--all');
git('commit', '--amend', '--quiet', ...(message ? ['--file', message] : ['--no-edit']));
git('tag', '--force', '--annotate', tag, '--message', tagMessage);

console.log(`${git('log', '-1', '--format=%h %s')}, tagged ${tag}`);
