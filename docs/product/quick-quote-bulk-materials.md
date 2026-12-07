# Bulk Area material changes in Quick Quote

In Build Quote → Areas, check one or more Area rows and choose **Material**
in the selection toolbar. The edit can select a Catalog variant or a custom
name, copy an existing Area's saved material, or explicitly clear material
from the selected Areas. Nothing changes until Apply. A single Undo restores
the whole selection. Existing selection actions (SF rate, duplication,
customer visibility, display mode, deletion) remain available.

Scope: only the checked editable Areas and their linked live countertop
takeoff lines pick up the material selection. Do not revise selling prices,
measurements, manually priced lines, or sinks; catalog buying snapshots use
the same existing picker and storage paths as an individual Area edit.
General Takeoffs, locked quotes, pricing schedules, foreign-owned quotes
and role preview are excluded. Copy uses saved reference details without
copying selling rates. Clear preserves any independently pinned materials.
No schema or ownership-policy change.

Release verification: exercise the Areas entry point on phone and desktop,
including Catalog variant, Cancel, explicit Apply, one-step Undo, copy, clear,
unchecked Areas, and reload. For authenticated acceptance, use only a
disposable staging quote. Confirm owner persistence after a fresh login and
verify an independent user cannot read that quote's Areas. Confirm exact
Cloudflare deployment and signed-in startup before declaring it live.

## Approved release, December 7, 2026

The owner approved this production-only batch after successful isolated signed-in staging. The staging owner saved and reopened the selected Area updates with unchanged selling rates and quantities; a second authenticated estimator could not read the quote's Areas. This was disposable fixture coverage, not a replay of production policies. The final desktop and phone regression covers Cancel, Catalog variants, one guarded Undo, copy, clear and reload. The final local production build and all 2,360 tests passed. No database or Cloudflare configuration changes and no GitHub Actions dispatch. This release commit changes only this document relative to the tested review source; actual Cloudflare publication is verified independently.
