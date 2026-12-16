# Compact Log Activity composer

The Related records picker links matches or offers **Create new**. Choose Deal,
Company or Person from the same popover; the typed name is prefilled in the
existing inline creation form. Optional details and the explicit Create & link
confirmation stay intact. Quotes can still be linked, but they cannot be
created from a call. A focused existing match wins on Enter; Escape backs
out of the type selection before closing the picker. Canceling the inline
editor never creates a record. After explicit creation, the record is
independent of whether the Activity is saved.

General is the visible default for a new untyped activity and has its own
method in CRM history. It counts as an activity, not a call. Drafts retain the
selected method; Call, Email, Text, Video call and In person remain available.
Typed Call, Email, and Meeting tasks keep their corresponding preset for Log
& complete. The type controls use a compact row on desktop.

This does not change CRM access, contact submissions, quote creation or mobile
keyboard policy. Verify persisted General and Call, matched-record linking,
keyboard Create new, type selection, prefilled fields, cancel, and prior
Company/Deal details on desktop and simulated phones. All tests use local
synthetic records; no production records are needed for release smoke.
