# Drive the test SUV (P2-420)

The car platform's first car, `suv_mule`, can be driven in the play build. It is there to test the chassis, the
suspension, the steering and the engine. The body comes later.

## Start it

On the dashboard, under "Play the latest build", there are two buttons:

- **Test SUV**: the city, at the same start as the plain Play button (Meera, Netaji Subhash Marg by Chandni Chowk), in
  the test SUV instead of the normal car.
- **Test SUV on the course**: the flat test course: a long straight, kerb slabs, a flyover with 6 percent ramps and deck
  joints, a junction and a 3 m gali with a right turn.

The plain "Play the latest build" button is unchanged: Meera in the normal car.

The buttons open the latest stable copy, the same one Play opens. The SUV is in that copy once the task is merged and
the copy is refreshed ("Refresh" under the button).

From a terminal in the project folder, the same starts are:

```
npm run play -- --vehicle=suv_mule
npm run play -- --scene=course --vehicle=suv_mule
```

## Keys

| Key | What it does |
|---|---|
| W or Up | throttle |
| S or Down | brake, then reverse when stopped |
| A, D or Left, Right | steer |
| Space | handbrake |
| V | camera view (the SUV starts in the wide chase view) |
| C | look back |
| F | get out, and back in when you stand by the car |
| L | change the time of day |
| Esc or P | pause menu |
| F8 | fly mode (F8 again lands you on the road) |

## What to try

- On the course: full throttle down the straight, hard braking, the kerb slabs (one side and both sides), the flyover
  ramp at speed and the deck joints, the gali corner.
- In the city: Netaji Subhash Marg at city speed, braking into the Red Fort crossing, kerbs and the turns around it.

## What is a stand-in

- The body is a grey box (the `mule_suv` mule body). It has the real size, wheelbase and weight of the SUV but no shape,
  no glass, no lights and no interior.
- No damage visuals yet: the body does not dent.
- Traffic does not use the platform cars yet; only your car is the SUV.
