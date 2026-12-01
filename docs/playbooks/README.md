# Task playbooks

Short guides for common agent work — **APPLY-phase task guides** invoked while executing a plan (PAUL loop: see workspace `.agents/rules/paul-loop.md`). Each lists **files and symbol names** to search — not line numbers.

| Playbook | Use when |
| --- | --- |
| [label-ocr-and-parsing.md](./label-ocr-and-parsing.md) | Wrong/missing nutrients from photos, slow OCR, EasyOCR/Tesseract behavior |
| [food-import-ui.md](./food-import-ui.md) | Upload progress, import UX, `/api/uploads` client flow |
| [family-privacy.md](./family-privacy.md) | Family/kiosk APIs, weight must not leak |
| [server-deploy-production.md](./server-deploy-production.md) | Dev clone vs host stack, `./deploy.sh` |
| [data-backup-recovery.md](./data-backup-recovery.md) | `data/` backups, deploy data guard, empty-household prevention |
| [password-recovery.md](./password-recovery.md) | Forgotten password with no email/SMS; server-driven token reset or direct DB reset |
| [../WINDOWS-TROUBLESHOOTING.md](../WINDOWS-TROUBLESHOOTING.md) | WSL, CRLF, `.env`, Docker, `deploy-from-windows.bat` |

Full feature index: [CODE-MAP.md](../CODE-MAP.md).
