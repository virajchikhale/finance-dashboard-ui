#!/usr/bin/env python3
"""Builds the importable "Add Expense" shortcut from add-expense.plist.

    python3 shortcut/make_shortcut.py

Writes "shortcut/Add Expense (unsigned).shortcut". It holds no URL and no key: the Shortcut asks for
your Shortcut link on its first run and keeps it on the phone. Sign it on a Mac before importing it
on the iPhone; see docs/shortcut.md.
"""
import argparse
import plistlib
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
SOURCE = HERE / 'add-expense.plist'
OUTPUT = HERE / 'Add Expense (unsigned).shortcut'


def main():
    argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter).parse_args()
    raw = SOURCE.read_bytes()
    if re.search(rb'\?key=[A-Za-z0-9_-]{32,}', raw):  # a real key, not the pattern the Shortcut checks links with
        sys.exit(f'{SOURCE.name} contains a key. Remove it: the Shortcut asks for the link when it runs.')
    shortcut = plistlib.loads(raw)
    OUTPUT.write_bytes(plistlib.dumps(shortcut, fmt=plistlib.FMT_BINARY))
    print(f'Wrote {OUTPUT}')
    print(f'Next, on a Mac:  cd shortcut && shortcuts sign --mode anyone -i "{OUTPUT.name}" -o "Add Expense.shortcut"')


if __name__ == '__main__':
    main()
