"""The browser test: a driver of Playwright that runs a bundle in Chromium, see bazel/playwright.bzl."""

load("@aspect_rules_js//js:defs.bzl", "js_test")

_CHROMIUM = ["@playwright_chromium//:chromium", "@playwright_chromium//:runtime"]

def browser_test(name, bundle, entry_point, env = {}, data = [], tags = []):
    """A test that runs the driver entry_point on the bundle in Chromium.

    The driver reads the executable of the browser from HUB_BROWSER_EXECUTABLE.

    Args:
        name: The name of the test
        bundle: The bundle that the driver serves, its first argument
        entry_point: The driver
        env: More variables of the test
        data: More files of the driver
        tags: The tags of the test
    """
    test_env = {"HUB_BROWSER_EXECUTABLE": "$(rootpath @playwright_chromium//:chromium)"}
    test_env.update(env)
    js_test(
        name = name,
        size = "large",
        args = ["$(rootpath {})".format(bundle)],
        data = [bundle, "//:node_modules/playwright-core"] + data + _CHROMIUM,
        entry_point = entry_point,
        env = test_env,
        no_copy_to_bin = _CHROMIUM,
        tags = tags + ["chromium"],
    )
