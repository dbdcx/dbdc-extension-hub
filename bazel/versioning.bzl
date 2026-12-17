"""Repository rule that writes the version of the DBDC Extension Hub from git into version.env."""

# The output of `git describe --tags --long` that CI may determine once per workflow run and give every job
DESCRIBE_ENV = "HUB_GIT_DESCRIBE"

def _git(repository_ctx, repo_root, args):
    result = repository_ctx.execute(["git"] + args, working_directory = repo_root, timeout = 5)
    return result.stdout.strip() if result.return_code == 0 else ""

def _hub_version_repository_impl(repository_ctx):
    repo_root = str(repository_ctx.path(Label("//:MODULE.bazel")).dirname)

    # Watch git state so Bazel re-evaluates this rule when HEAD or tags change.
    git_dir = repository_ctx.path(repo_root + "/.git")
    repository_ctx.watch(git_dir.get_child("HEAD"))
    packed_refs = git_dir.get_child("packed-refs")
    if packed_refs.exists:
        repository_ctx.watch(packed_refs)

    # getenv makes the repository rule run again when the variable changes
    describe = (repository_ctx.getenv(DESCRIBE_ENV) or "").strip()
    if describe == "":
        describe = _git(repository_ctx, repo_root, ["describe", "--tags", "--long"])

    # <tag>-<commits since the tag>-g<commit>, the tag is v<major>.<minor>.<patch>. Without a tag the version is
    # 0.0.0 with the number of commits and the commit, without a commit it is 0.0.0.
    major, minor, patch = 0, 0, 0
    dev = 0
    commit = "unknown"
    parts = describe.rsplit("-", 2) if describe != "" else []
    if len(parts) == 3:
        digits = parts[0].lstrip("v").split(".")
        if len(digits) >= 3 and all([d.isdigit() for d in digits[:3]]):
            major, minor, patch = int(digits[0]), int(digits[1]), int(digits[2])
        dev = int(parts[1]) if parts[1].isdigit() else 0
        commit = parts[2].lstrip("g")
    else:
        head = _git(repository_ctx, repo_root, ["rev-parse", "--short=9", "HEAD"])
        count = _git(repository_ctx, repo_root, ["rev-list", "--count", "HEAD"])
        if head != "":
            commit = head
            dev = int(count) if count.isdigit() else 0

    if commit == "unknown":
        version = "0.0.0"
    elif dev == 0 and len(parts) == 3:
        version = "{}.{}.{}".format(major, minor, patch)
    else:
        version = "{}.{}.{}-dev.{}.g{}".format(major, minor, patch + 1 if len(parts) == 3 else patch, dev, commit)

    # KEY=VALUE pairs that the genrules read with awk
    repository_ctx.file("version.env", """HUB_VERSION_COMMIT={commit}
HUB_VERSION_TEXT={version}
""".format(commit = commit, version = version))

    repository_ctx.file("BUILD.bazel", """
package(default_visibility = ["//visibility:public"])
exports_files(["version.env"])
""")

hub_version_repository = repository_rule(
    implementation = _hub_version_repository_impl,
    doc = "Generates version.env (KEY=VALUE) from git describe for the genrules of the packages.",
    local = True,
)
