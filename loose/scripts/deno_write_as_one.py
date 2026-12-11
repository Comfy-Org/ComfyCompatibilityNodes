"""Make the deno loader's multi-widget writes apply as one (argv: loader JS files to patch in place)."""
import pathlib
import sys

PAIRS = [
    ('''        const currentPaths = new Set(getPaths());
        disabledWidget.value = [...new Set(paths)].filter((path) => currentPaths.has(path)).join("\\n");
        disabledWidget.callback?.(disabledWidget.value);
''', '''        const currentPaths = new Set(getPaths());
        writeWidgets(() => {
            disabledWidget.value = [...new Set(paths)].filter((path) => currentPaths.has(path)).join("\\n");
            disabledWidget.callback?.(disabledWidget.value);
        });
'''),
    ('''        const deduped = paths.filter(Boolean);
        pathsWidget.value = deduped.join("\\n");
        if (disabledWidget) {
            const currentPaths = new Set(deduped);
            disabledWidget.value = getDisabledPaths().filter((path) => currentPaths.has(path)).join("\\n");
            disabledWidget.callback?.(disabledWidget.value);
        }
        pathsWidget.callback?.(pathsWidget.value);
''', '''        const deduped = paths.filter(Boolean);
        writeWidgets(() => {
            pathsWidget.value = deduped.join("\\n");
            if (disabledWidget) {
                const currentPaths = new Set(deduped);
                disabledWidget.value = getDisabledPaths().filter((path) => currentPaths.has(path)).join("\\n");
                disabledWidget.callback?.(disabledWidget.value);
            }
            pathsWidget.callback?.(pathsWidget.value);
        });
'''),
    ('''    function writeDisabledPaths(paths) {
''', '''    function writeWidgets(write) {
        writingWidgets = true;
        try {
            write();
        } finally {
            writingWidgets = false;
        }
    }

    function syncUnlessWriting() {
        if (!writingWidgets) {
            syncLoaderStateFromWidget();
        }
    }

    function writeDisabledPaths(paths) {
'''),
    ('''    let renderedDisabledValue = null;
''', '''    let renderedDisabledValue = null;
    let writingWidgets = false;
'''),
    ('''    syncLoaderStateWhenSet(pathsWidget, syncLoaderStateFromWidget);
    syncLoaderStateWhenSet(disabledWidget, syncLoaderStateFromWidget);
''', '''    syncLoaderStateWhenSet(pathsWidget, syncUnlessWriting);
    syncLoaderStateWhenSet(disabledWidget, syncUnlessWriting);
'''),
]

for name in sys.argv[1:]:
    path = pathlib.Path(name)
    text = path.read_text()
    for old, new in PAIRS:
        assert text.count(old) == 1, (name, old[:60])
        text = text.replace(old, new)
    path.write_text(text)
