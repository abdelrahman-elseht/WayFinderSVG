# Door leaves (D023)

Hinge rule (same on every floor): standing in the corridor facing into the block (along the notch's inward normal), the hinge is the LEFT end of the opening. Leaf swings outward 30 degrees into the corridor; if that overlaps a block/equipment footprint by more than 0.3 square units, inward 30 degrees; if that also collides, closed in the notch mouth.

Source-backed: NO. Floor 01 review data has `arcPathId`/`leafPathId` per door, GF and 02 have none, and the stored `sourceDoorSegment` has no hinge side. Using real swing data on 01 only would make floors inconsistent, so no floor uses it. The rule is illustrative; room details still say the door location is unconfirmed. A source-backed hinge for floor 01 is possible later by reading those path ids from maps/B03/01/source.

Result: GF 36, 01 39, 02 17 leaves, all outward, 0 collisions (collision-check.json). Doors facing away from the camera (north edges) show only as a small wedge over the roof edge; that is a view-angle effect.
Forced-colors: leaves stay visible, black (#000000) against the #F2F2F2 roofs.
