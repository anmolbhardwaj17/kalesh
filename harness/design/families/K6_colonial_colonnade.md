# K6 Colonial colonnade

Written by `node tools/bake/areas/families.mjs --write` from `harness/data/areas/families.json` (P2-951). Do not edit by hand: change the family row or a zone row there and rerun.

Two and three storey blocks with a public colonnade along the street: Connaught Place's white Tuscan colonnades first (the CP trial kit), and at the common level the other arcaded colonial fronts (Town Hall and the bank row, the Old Delhi station arcade).

Kit: **blockout**. Until the kit is made, the code kits `colonnade`, `office`, `bazaar` stand in as blockout. Tasks: P2-834, P2-836, P2-839, P2-841, P2-843, P2-845.

## Zones: 5, 82 ha drawn

Building sets that map here: `colonial_cbd`.

| Zone | Name | Set | ha | Why |
|---|---|---|---|---|
| PD/Z-CIVIC | Town Hall, the gardens and the bank row | institutional_offices | 24 | override: Town Hall and the bank row on Chandni Chowk are colonial fronts with colonnades and arcades, not office slabs. |
| CP/CP-01 | Inner Circle and Central Park | colonial_cbd | 26 | by its set |
| CP/CP-02 | Outer Circle west: the cinema corner | colonial_cbd | 13 | by its set |
| CP/CP-03 | Outer Circle east: the Barakhamba mouth and Shanti Market | colonial_cbd | 12 | by its set |
| KG/KG-04 | Old Delhi station | transit | 7 | override: The Old Delhi station front is about 200 m of two storey arcade (area sheet kashmere_gate_transit): a colonnade front in red brick. Its towers are a landmark. |

## Size sheet (common level)

| Measure | Value |
|---|---|
| Floors (p10, p50, p90) | 2, 2, 3 |
| Storey height | 4.2 m, ground storey 5 m |
| Plot frontage | 30 to 150 m |
| Building depth | 15 to 30 m |
| Setback from the road edge | 0 m |
| Parapet | 1.2 m |

Evidence: district bible colonial_cbd (curved two storey colonnaded blocks); area sheet kashmere_gate_transit (the Old Delhi station front about 200 m of two storey arcade, about 10 m to the parapet, floors about 4.5 m); the measured CP dimensions come from P2-834.

## The 8 pieces

| Slot | Piece | What it is | Width m | Height m |
|---|---|---|---|---|
| gf_shop | `k6_colonnade_shop` | Shop front at the back of the colonnade walk, glazed with its board band | 3.5 to 4.5 | 4.5 to 5.5 |
| gf_plain | `k6_colonnade_bay` | Open colonnade bay: a Tuscan column or pier, the beam, the walk ceiling and floor strip | 3.5 to 4.5 | 4.5 to 5.5 |
| up_window | `k6_upper_window` | Upper bay with a tall sash window, pilasters and the first floor band | 3.5 to 4.5 | 3.8 to 4.5 |
| up_balcony | `k6_upper_terrace` | First floor terrace over the colonnade behind a balustrade | 3.5 to 4.5 | 1 to 4.5 |
| corner | `k6_block_end` | Block end piece where a radial road cuts the circle, a raised parapet over it | 4 to 8 | 8 to 11 |
| parapet | `k6_balustrade` | Cornice and parapet with balusters | 3.5 to 4.5 | 1 to 1.4 |
| roof_room | `k6_roof_hoarding` | Set back stair room and a hoarding frame standing on the roof | 4 to 12 | 3 to 8 |
| entry | `k6_passage_arch` | Arched passage through a block to the Middle Circle side | 3.5 to 6 | 5 to 8 |

## Colours

Walls (share of fronts): white_render #ece8dc 60%, cream #e8dcc0 30%, brick_red #8a4a3a 10%.
Trim: pale_stone #d8cfb8, dark_grey #66686a, green_timber #4f7a52.

Evidence: archetype colonial_cbd (white render, cream); the Old Delhi station and Town Hall fronts (brick red) as an estimate. Words of `harness/data/areas/palette.json`; every channel 30 to 240 sRGB (the base colour rule).

## Roof

`balustrade_hoarding`: Flat roof behind a balustraded parapet over a cornice, stair rooms set back, big hoarding frames standing on the roof (Connaught Place). Parts: stair_room, hoarding_frame, water_tank_black.

## Sub-kits in the area refinement

- Connaught Place inner and outer circle (the CP trial)
- Town Hall and the Chandni Chowk bank row
- the Old Delhi station arcade in red brick (its towers are a landmark)

## Photos

The dated Delhi photo board and the measured size sheet are P2-834; until then the evidence above is the zone area sheets in `harness/design/areas/`.
