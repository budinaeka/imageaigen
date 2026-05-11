# ImageAIgen Change Workflow

Stable branch: `main`

## Rules

1. Keep `main` as the stable live baseline.
2. Do not commit `.env`, `node_modules/`, `dist/`, or generated uploads/media.
3. For UI redesign work, create static mockups first for review before changing the live app.
4. Keep existing app copy/text unchanged during visual redesigns unless copy changes are explicitly requested.
5. Run tests/build before restarting the production service.

## Branch naming

- `mockup/...` for static previews
- `feat/...` for approved features
- `fix/...` for bug fixes
- `chore/...` for maintenance

## Production commands

```bash
cd /home/ubuntu/ImageAIgen
npm test
npm run build
sudo systemctl restart imageaigen
sudo systemctl status imageaigen --no-pager
```

## Rollback commands

Inspect history:

```bash
git log --oneline --decorate --graph -20
```

Discard uncommitted edits:

```bash
git restore .
```

Reset to a known commit:

```bash
git reset --hard <commit_hash>
sudo systemctl restart imageaigen
```
