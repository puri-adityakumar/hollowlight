#!/usr/bin/env python3
"""Assemble Hollowlight's single offline HTML from the nine unit scripts.

Usage:
  python3 build.py [--root DIR] [--out FILE] [--template FILE] [--check]

Each unit lives at <root>/<unit>/<unit>.js and runs as a classic script that
extends window.HL. The engine unit is inlined first, then the other eight,
followed by a tiny boot line so the page starts as soon as the document is
ready.
"""
import argparse
import os
import sys

UNITS = ["engine", "loop", "valley", "grove", "knight", "creatures", "atmosphere", "sound", "hud"]
MARK_HEAD = "<!-- HL_HEAD -->"
MARK_SCRIPTS = "<!-- HL_SCRIPTS -->"


def read_unit(root, unit):
    path = os.path.join(root, unit, unit + ".js")
    if not os.path.isfile(path):
        raise FileNotFoundError("missing unit file: " + path)
    with open(path, "r", encoding="utf-8") as fh:
        src = fh.read()
    if not src.strip():
        raise ValueError("empty unit file: " + path)
    return src


def safe_inline(src):
    # A literal </script inside a string would terminate the inline script tag.
    return src.replace("</script", "<\\/script")


def build(root, out, template_path):
    template = None
    candidates = [template_path] if template_path else [
        os.path.join(os.path.dirname(os.path.abspath(__file__)), "index.template.html"),
        os.path.join(root, "engine", "index.template.html"),
    ]
    for cand in candidates:
        if cand and os.path.isfile(cand):
            with open(cand, "r", encoding="utf-8") as fh:
                template = fh.read()
            break
    if template is None:
        raise FileNotFoundError("missing template: " + str(candidates))
    for mark in (MARK_HEAD, MARK_SCRIPTS):
        if mark not in template:
            raise ValueError("template is missing marker " + mark)

    problems = []
    sources = {}
    for unit in UNITS:
        try:
            sources[unit] = read_unit(root, unit)
        except (FileNotFoundError, ValueError, OSError) as exc:
            problems.append(str(exc))
    if problems:
        raise RuntimeError("cannot build Hollowlight:\n  - " + "\n  - ".join(problems))

    head = "\n".join([
        "<style>",
        "html,body{margin:0;min-height:100%;background:#05060b;color:#e8dcc6}",
        "</style>",
    ])
    parts = []
    for unit in UNITS:
        parts.append("<script>\n/* == Hollowlight unit: %s == */\n%s\n</script>" % (unit, safe_inline(sources[unit]).rstrip()))
    parts.append("<script>\nwindow.HL && typeof window.HL.__boot === 'function' && window.HL.__boot();\n</script>")
    scripts = "\n".join(parts)

    html = template.replace(MARK_HEAD, head, 1).replace(MARK_SCRIPTS, scripts, 1)
    out_dir = os.path.dirname(os.path.abspath(out))
    if out_dir:
        os.makedirs(out_dir, exist_ok=True)
    with open(out, "w", encoding="utf-8") as fh:
        fh.write(html)
    return html, len(html)


def main(argv=None):
    here = os.path.dirname(os.path.abspath(__file__))
    parser = argparse.ArgumentParser(description="Inline Hollowlight's nine units into one offline HTML file.")
    parser.add_argument("--root", default=os.path.dirname(here), help="handoff root holding the unit folders (default: parent of engine/)")
    parser.add_argument("--out", default=None, help="output HTML path (default: <root>/hollowlight.html)")
    parser.add_argument("--template", default=None, help="HTML template path (default: engine/index.template.html)")
    parser.add_argument("--check", action="store_true", help="validate that all units exist and are non-empty, then exit")
    args = parser.parse_args(argv)

    root = os.path.abspath(args.root)
    out = os.path.abspath(args.out) if args.out else os.path.join(root, "hollowlight.html")
    try:
        if args.check:
            missing = []
            for unit in UNITS:
                try:
                    read_unit(root, unit)
                except (FileNotFoundError, ValueError, OSError) as exc:
                    missing.append(str(exc))
            if missing:
                print("INCOMPLETE: " + "; ".join(missing), file=sys.stderr)
                return 1
            print("OK: all %d units present under %s" % (len(UNITS), root))
            return 0
        html, size = build(root, out, args.template)
    except Exception as exc:  # report cleanly, non-zero exit
        print("build failed: " + str(exc), file=sys.stderr)
        return 1
    markers_left = MARK_HEAD in html or MARK_SCRIPTS in html
    if markers_left:
        print("build failed: unreplaced template markers remain", file=sys.stderr)
        return 1
    print("built %s (%d bytes, %d units)" % (out, size, len(UNITS)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
