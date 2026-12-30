# PlaySpark AR Lab

Children find a space friend using one clue at a time, in a paper studio or their room.
The free quest teaches how to recognize Mars. The pass adds matching, recall and ordering.
See [the design and controls](ar-lab/design.md) and [verification](final-evidence.md).
The standalone Vite entry and Playroom tile are implemented. Procedural toys, room placement,
tabletop rendering, parent setup, local pass and certificate are included. Release work remains
for a real checkout URL, the store's license format and physical phone testing.

The desktop AR view now uses a stationary webcam layout with a mirrored selfie
feed. All choices fit without a gyro. Clicks, touch, and optional fingertip holds
share the same planet picking logic. Mobile rear-camera mode keeps the search arc
and offers previous and next arrows alongside motion and drag.

# Rooftop Rescue

Kids guide a little courier robot across a sunset rooftop garden to deliver sunshine seeds. The robot moves forward on its own. Players change lanes to collect seeds and avoid planters, and duck under low arches. Bumps briefly slow the robot. The seed total determines the delivery result, and a round can be replayed immediately.

The original course takes about 60 seconds without bumps. It opens with center seeds, then introduces left and right rewards, a single planter, and a low arch. The middle alternates challenges with recovery stretches. Near the end, planters and arches appear together, so players have to read the lane ahead and duck on time.

The 3D camera follows from behind and adapts to portrait and landscape. The route uses a dark blue surface with gold seeds, coral planters, and legible overhead arches. Camera input is optional, with the same lane and duck actions available through touch and keyboard.

## PlaySpark Body AR

Design brief. Early readers can become a creature, explore a body or catch a learning object. A mirrored stage shows the effect of each move. A second path uses large touch and keyboard controls. Ten activities share one optional local camera. The room and the child's images are never saved. Use a colorful cut-paper toy world, soft shadows and matching jointed 3D characters.

Core loop. Follow a pose or identify and reach the requested target. The challenge comes from telling poses, letters or planets apart and controlling reach. An incorrect try gives a specific hint and keeps earlier successes. A match advances the sequence, with an illustrated result and replay at the end. Family play waits for each participant to contribute. There is no clock or elimination.

Encounter plan. Use a fixed front stage with the whole body visible. Mirror games build from one arm to coordinated poses, collecting rounds change the targets, anatomy highlights different bones, kicks alternate sides, and family rounds use two to four independent slots. The pose coach and joint confidence cues support recovery. An editable routine lets a child reorder moves for another round.

Implementation in progress. The Body AR entry is independent of the existing Solar System and shares the production offline pack. Models, illustration, tracking and tests are local. Browser checks follow integration.

Body AR integrated. All ten activities run from Move & Play with button and camera paths. The final pass isolated the celebration opacity from later frames, improved the on-screen coach, added a deliberate foot motion threshold and confirmed that moving to the end screen closes tracking. No external jobs or new dependencies were necessary. See the Body AR section in final-evidence.md for the browser run and remaining physical-device checks.

## Body AR garden and islands

Magic Wings stays in its original slot. The player watches a short sequence and predicts the next pose to grow a flower. Five patterns build from alternating two moves to a three-move repeat. The existing routine editor, camera mask and free play remain available.

Lava Number Islands uses three positions and a deliberate arm raise to guide a little dinosaur across the lava. Five untimed crossings practise one chosen number skill. Touch and keyboard choose the same islands. Feedback preserves the challenge after a miss, and the end screen allows replay.

Both activities use the existing local pose model and camera lifecycle. Completed checks cover repeat inputs, tracking gaps, lesson correctness, screen sizes and a production browser run using the simulated camera. The garden uses the same foreground mask as the butterfly wings. Lava uses a Three.js scene with an illustrated fallback. All artwork is procedural and the release has no new dependencies. See the garden and islands section in final-evidence.md.
