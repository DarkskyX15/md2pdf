# Repository guidelines for agents

## Before you start

1. If the repository contains a local `.agents/` directory, read its contents before planning, editing, reviewing, or testing. Start with `.agents/AGENTS.md` if present and follow the local collaboration guidance, including any instructions for assigning tasks and selecting models. If the directory is absent, continue with this guide. Keep local instructions out of Git.
2. Read the [engineering notes index](notes/README.md). Identify the relevant areas, then check their specifications in `notes/specs/<area>/` and recent changes in `notes/changes/<area>/` before designing or modifying code.

## Documentation

- Record substantial changes and new components in the relevant notes area. Keep the component specification current and follow the change record format in the notes index.
- Reuse existing areas. When adding an area, register it in both language versions of the index.
- Keep `README.md` in English and `README.zh-CN.md` in Simplified Chinese. Update both together and preserve the language switch and relative links.

## Signed commits

This repository uses GPG signing (`commit.gpgsign = true`). Never bypass signing with `--no-gpg-sign` or by changing Git configuration.

On Windows, an agent terminal may run on a hidden desktop. If it starts `gpg-agent`, the user may never see the pinentry dialog. **Do not launch `gpg-agent` from an agent terminal.**

1. Before committing, check for a running agent, for example with `Get-Process -Name gpg-agent` in PowerShell.
2. If no agent is running, signing fails, or a commit hangs, stop any stalled commit. Ask the user to run `gpgconf --launch gpg-agent` in a regular desktop terminal or open Kleopatra.
3. Retry once the user confirms that the agent is running. Leave passphrase entry to the user in the local pinentry dialog.
