# Edit linked Deals from Log Activity

The activity method tiles use 21 px icons and larger buttons again. The Log
Activity search covers all supported records without a visible type filter.
Creating records still asks for their type, and replacing an unavailable link
still restricts the matching records to that same type. The Task form retains
its filter.

After linking a Deal, choose **Edit linked Deal**. Select a linked Deal and its
**Bid due date** or **Next action**. The panel shows the current value before
the replacement. **Save Deal change** is an explicit, separate save; saving or
discarding the activity draft does not change or undo the Deal save. Canceling
the edit leaves the Deal alone. Existing CRM edit permissions and deadline
history are preserved; a change to the current value seen in the form blocks
the edit until the field is reopened. This adds no roles or schema changes.

Local acceptance covers the previous compact controls, linking, create-and-link,
date history, next action, cancel, conflicts and draft preservation on desktop
and narrow phone viewports. Production release is separate; revert the combined
UI commit(s) if necessary, without touching already saved CRM records.
