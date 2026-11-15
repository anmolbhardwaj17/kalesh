# Road widths measured against the bake (P2-046)

Measured kerb to kerb from Esri World Imagery (zoom 19 tiles, about 0.24 m a pixel, fetched 2026-11-15) on the ruler sheets of `tools/inspector/widthsheet.mjs` (harness/reports/map/widths/before_*.png). Baked: the lane model's carriageway (drive lanes plus parking or gore beside them, no kerb) at the station nearest the point, before and after this task. Each carriageway of a divided road is measured on its own. Data: `harness/data/road_widths.json`. Readings are good to about 1 m; trees hide the kerbs on most Lutyens roads.

## Fixed roads (applied by the repair layer)

| Road | Point | Measured m | Baked before m | Baked after m | After vs measured |
|---|---|---|---|---|---|
| Middle Circle | middle_circle_1 | 10 | 3 | 9.6 | -4% |
| Middle Circle | middle_circle_2 | 11 | 3 | 9.6 | -13% |
| Middle Circle | middle_circle_3 | 9.5 | 3 | 9.6 | +1% |
| Middle Circle | middle_circle_4 | 9 | 3 | 9.6 | +7% |
| Middle Circle | middle_circle_5 | 9.5 | 3 | 9.6 | +1% |
| Outer Circle | outer_circle_1 | 16 | 13.2 | 17 | +6% |
| Outer Circle | outer_circle_3 | 17 | 13.2 | 17 | 0% |
| Outer Circle | outer_circle_4 | 17 | 13.2 | 17 | 0% |
| Outer Circle | outer_circle_5 | 18.5 | 13.2 | 17 | -8% |
| Radial Road 3 | radial_road_3_1 | 10 | 6.6 | 10.5 | +5% |
| Radial Road 3 | radial_road_3_2 | 11 | 6.6 | 10.5 | -5% |
| Radial Road 4 | radial_road_4_1 | 13 | 9.9 | 13 | 0% |
| Radial Road 4 | radial_road_4_2 | 13 | 9.9 | 13 | 0% |
| Radial Road 4 | radial_road_4_3 | 14 | 9.9 | 13 | -7% |
| Radial Road 6 | radial_road_6_1 | 12 | 6.6 | 11.1 | -8% |
| Radial Road 6 | radial_road_6_2 | 11 | 6.6 | 11.1 | +1% |
| Radial Road 7 | radial_road_7_1 | 12 | 6.6 | 10.8 | -10% |
| Radial Road 7 | radial_road_7_2 | 11 | 6.6 | 10.8 | -2% |
| Radial Road 7 | radial_road_7_3 | 10 | 6.6 | 10.8 | +8% |
| Janpath | janpath_1 | 9.5 | 7.75 | 9.9 | +4% |
| Janpath | janpath_2 | 9 | 6.6 | 9.9 | +10% |
| Janpath | janpath_3 | 10.5 | 7.54 | 9.9 | -6% |
| Barakhamba Road | barakhamba_road_2 | 9 | 6.6 | 9.9 | +10% |
| Barakhamba Road | barakhamba_road_3 | 9 | 6.6 | 9.9 | +10% |
| Baba Kharak Singh Marg | baba_kharak_singh_marg_2 | 9.5 | 6.6 | 9.9 | +4% |
| Nai Sarak | nai_sarak_1 | 8 | 1.8 | 8 | 0% |
| Nai Sarak | nai_sarak_2 | 9 | 2.1 | 8 | -11% |
| Nai Sarak | nai_sarak_3 | 8.5 | 6 | 8 | -6% |
| Matia Mahal | matia_mahal_1 | 6 | 3.3 | 5 | -17% |
| Matia Mahal | matia_mahal_2 | 5.5 | 3.3 | 5 | -9% |
| Matia Mahal | matia_mahal_3 | 4 | 2.5 | 5 | +25% |
| Fasil Road | fasil_road_1 | 5 | 1.8 | 5 | 0% |
| Sitaram Bazar Road | sitaram_bazar_road_3 | 5.5 | 1.8 | 5 | -9% |
| Ballimaran | ballimaran_1 | 6.5 | 1.8 | 5.5 | -15% |
| Ballimaran | ballimaran_2 | 6 | 6 | 5.5 | -8% |
| Ballimaran | ballimaran_3 | 5 | 1.8 | 5.5 | +10% |
| Chitli Qabar Bazar | chitli_qabar_bazar_1 | 4 | 1.8 | 4 | 0% |
| Chitli Qabar Bazar | chitli_qabar_bazar_2 | 4.5 | 1.8 | 4 | -11% |
| Chitli Qabar Bazar | chitli_qabar_bazar_3 | 4 | 2.2 | 4 | 0% |
| Lal Kuan Bazar | lal_kuan_bazar_1 | 10 | 6.6 | 9 | -10% |
| Lal Kuan Bazar | lal_kuan_bazar_2 | 10 | 6.6 | 9 | -10% |
| Lal Kuan Bazar | lal_kuan_bazar_3 | 10.5 | 6.6 | 9 | -14% |
| Chawri Bazar | chawri_bazar_1 | 9 | 6.6 | 8 | -11% |
| Chawri Bazar | chawri_bazar_2 | 8.5 | 6.6 | 8 | -6% |
| Chawri Bazar | chawri_bazar_3 | 8 | 6.6 | 8 | 0% |
| Dakhni Rai Street | dakhni_rai_street_2 | 4 | 1.8 | 4 | 0% |
| Dakhni Rai Street | dakhni_rai_street_3 | 4 | 1.8 | 4 | 0% |
| Radial Road 5 | radial_road_5_1 | 12 | 9.9 | 10.8 | -10% |
| Arakashan Road | arakashan_road_1 | 10 | 6 | 9 | -10% |
| Arakashan Road | arakashan_road_2 | 10 | 6 | 9 | -10% |
| Deshbandhu Gupta Road | deshbandhu_gupta_road_1 | 9.5 | 6.6 | 9.9 | +4% |
| Deshbandhu Gupta Road | deshbandhu_gupta_road_3 | 9.5 | 6.6 | 9.9 | +4% |

## Fixed roads, summary

| Road | Points | Measured mean m | Survey width | Baked after mean m | After vs measured | Within 15% |
|---|---|---|---|---|---|---|
| Middle Circle | 5 | 9.8 | 9.6 (3 lanes) | 9.6 | -2% | yes |
| Outer Circle | 4 | 17.1 | 17 (5 lanes) | 17 | -1% | yes |
| Radial Road 3 | 2 | 10.5 | 10.5 (3 lanes) | 10.5 | 0% | yes |
| Radial Road 4 | 3 | 13.3 | 13 (4 lanes) | 13 | -3% | yes |
| Radial Road 6 | 2 | 11.5 | 11.1 (3 lanes) | 11.1 | -3% | yes |
| Radial Road 7 | 3 | 11 | 10.8 (3 lanes) | 10.8 | -2% | yes |
| Janpath | 3 | 9.7 | 9.9 (3 lanes) | 9.9 | +2% | yes |
| Barakhamba Road | 2 | 9 | 9.9 (3 lanes) | 9.9 | +10% | yes |
| Baba Kharak Singh Marg (one stretch) | 1 | 9.5 | 9.9 (3 lanes) | 9.9 | +4% | yes |
| Nai Sarak | 3 | 8.5 | 8 (2 lanes) | 8 | -6% | yes |
| Matia Mahal | 3 | 5.2 | 5 | 5 | -3% | yes |
| Fasil Road (one stretch) | 1 | 5 | 5 | 5 | 0% | yes |
| Sitaram Bazar Road (one stretch) | 1 | 5.5 | 5 | 5 | -9% | yes |
| Ballimaran | 3 | 5.8 | 5.5 | 5.5 | -6% | yes |
| Chitli Qabar Bazar | 3 | 4.2 | 4 | 4 | -4% | yes |
| Lal Kuan Bazar | 3 | 10.2 | 9 (2 lanes) | 9 | -11% | yes |
| Chawri Bazar | 3 | 8.5 | 8 (2 lanes) | 8 | -6% | yes |
| Dakhni Rai Street | 2 | 4 | 4 | 4 | 0% | yes |
| Radial Road 5 | 1 | 12 | 10.8 (3 lanes) | 10.8 | -10% | yes |
| Arakashan Road | 2 | 10 | 9 (2 lanes) | 9 | -10% | yes |
| Deshbandhu Gupta Road | 2 | 9.5 | 9.9 (3 lanes) | 9.9 | +4% | yes |

## Measured and not changed

| Road | Point | Measured m | Baked m | Note |
|---|---|---|---|---|
| Inner Circle | inner_circle_1 | 12 | 13 | Hero road with a spec file (4 lanes of 3.25 m): within 10 percent, left to the spec. |
| Inner Circle | inner_circle_4 | 14 | 13 | Hero road with a spec file (4 lanes of 3.25 m): within 10 percent, left to the spec. |
| Inner Circle | inner_circle_5 | 14 | 13 | Hero road with a spec file (4 lanes of 3.25 m): within 10 percent, left to the spec. |
| Radial Road 1 | radial_road_1_1 | 11 | 9.9 | Under trees; within 15 percent. |
| Radial Road 2 | radial_road_2_2 | 15 | 14.4 | Within 5 percent. |
| Baba Kharak Singh Marg | baba_kharak_singh_marg_3 | 11 | 9.9 | The northern stretch; within 15 percent. |
| Panchkuian Road | panchkuian_road_1 | 9.5 | 9.9 | Within 5 percent. |
| Fasil Road | fasil_road_2 | 6 | 6 | Outside the measured stretch the bake matches (6 m and 3.2 m). |
| Fasil Road | fasil_road_3 | 3.5 | 3.2 | Outside the measured stretch the bake matches (6 m and 3.2 m). |
| Sitaram Bazar Road | sitaram_bazar_road_1 | 6 | 6 | Outside the measured stretch the bake matches. |
| Sitaram Bazar Road | sitaram_bazar_road_2 | 6 | 6 | Outside the measured stretch the bake matches. |
| Main Bazar Road | main_bazar_road_1 | 6.5 | 6.6 | Within 15 percent. |
| Main Bazar Road | main_bazar_road_2 | 7.5 | 6.6 | Within 15 percent. |
| Urdu Bazaar Road | urdu_bazaar_road_3 | 7 | 6.6 | Within 10 percent. |
| Haidar Quli | haidar_quli_3 | 2.5 | 1.8 | A real gali of 2 to 3 m; the 1.8 m gali floor is close. Not changed. |
| Chel Puri | chel_puri_1 | 2.5 | 1.8 | A real gali; not changed. |
| Chel Puri | chel_puri_2 | 2.5 | 1.8 | A real gali; not changed. |
| Tilak Gali | tilak_gali_1 | 3 | 2.1 | A real gali; not changed. |
| Netaji Subhash Marg | netaji_subhash_marg_2 | 8.5 | 6.6 | One clear point only (22 percent wider): follow-up with more points. |
| Khari Baoli Road | khari_baoli_road_3 | 13 | 6.6 | Stalls and parked trucks hide the kerbs: follow-up with street photos. |
| Bahadur Shah Zafar Marg | bahadur_shah_zafar_marg_2 | 11 | 6.6 | Each carriageway about 3 lanes: part of the follow-up on main road lane counts. |

## Every named pilot road

Baked kerb to kerb width by share of the road's length (largest first). Status: fixed (in road_widths.json), checked (measured, not changed), sheet only (on a ruler sheet, kerbs not read: hidden under trees, stalls, or the sheet was left for a follow-up), not measured (not on a sheet in this pass).

| Road | Length m | Baked before m | Baked after m | Status |
|---|---|---|---|---|
| Mahatma Gandhi Marg | 7513 | 9.9 (44%), 14 (16%), 10.5 (15%) | 9.9 (44%), 14 (16%), 10.5 (15%) | sheet only |
| Pragati Maidan Tunnel | 4795 | 4.5 (43%), 6.6 (38%), 9.9 (11%) | 4.5 (43%), 6.6 (38%), 9.9 (11%) | not measured |
| Netaji Subhash Marg | 3833 | 6.6 (96%) | 6.6 (96%) | checked |
| Shyama Prasad Mukherji Marg | 3822 | 6.6 (93%) | 6.6 (93%) | not measured |
| Deen Dayal Upadhyay Road | 3502 | 6.6 (50%), 9.9 (49%) | 6.6 (50%), 9.9 (49%) | sheet only |
| Shraddhanand Road | 3007 | 6.6 (99%) | 6.6 (99%) | sheet only |
| Qutab Road | 2739 | 6.6 (100%) | 6.6 (100%) | not measured |
| Jawaharlal Nehru Marg | 2668 | 6.6 (82%), 11.1 (15%) | 6.6 (82%), 11.1 (15%) | sheet only |
| Bahadur Shah Zafar Marg | 2607 | 6.6 (52%), 9 (13%) | 6.6 (52%), 9 (13%) | checked |
| Asaf Ali Road | 2594 | 3.3 (65%), 6.6 (25%) | 3.3 (65%), 6.6 (25%) | sheet only |
| Tilak Marg | 2443 | 6.6 (57%), 4 (11%) | 6.6 (57%), 4 (11%) | sheet only |
| Kasturba Gandhi Marg | 2395 | 6.6 (99%) | 6.6 (99%) | sheet only |
| Chandni Chowk | 2268 | 6.6 (100%) | 6.6 (100%) | sheet only |
| Panchkuian Road | 1893 | 9.9 (100%) | 9.9 (100%) | checked |
| Vikas Marg | 1892 | 3.5 (52%), 6.6 (29%), 9.9 (12%) | 3.5 (52%), 6.6 (29%), 9.9 (12%) | sheet only |
| Sachivalaya Road Flyover | 1849 | 14 (55%), 7 (45%) | 14 (55%), 7 (45%) | not measured |
| Ring Road | 1796 | 14 (98%) | 14 (98%) | not measured |
| Barakhamba Road | 1721 | 6.6 (96%) | 9.9 (100%) | fixed |
| Bhagwan Das Road | 1691 | 6.6 (100%) | 6.6 (100%) | sheet only |
| Babu Ram Solanki Marg | 1635 | 6.6 (100%) | 6.6 (100%) | not measured |
| Copernicus Marg | 1516 | 6.6 (100%) | 6.6 (100%) | not measured |
| New Delhi Railway Station Flyover | 1494 | 6.6 (100%) | 6.6 (100%) | not measured |
| Maharaja Ranjeet Singh Marg | 1478 | 6.6 (59%), 3.3 (41%) | 6.6 (58%), 3.3 (42%) | not measured |
| Sachivalaya Road | 1450 | 6.6 (73%), 13.2 (26%) | 6.6 (73%), 13.2 (26%) | not measured |
| Janpath | 1416 | 7.3 (11%), 7.6 (11%) | 9.9 (84%) | fixed |
| Vivekanand Marg | 1362 | 6.6 (98%) | 6.6 (98%) | not measured |
| Chitli Qabar Bazar | 1322 | 1.8 (77%), 6 (14%) | 4 (100%) | fixed |
| Tolstoy Marg | 1287 | 6.6 (64%), 9.9 (34%) | 6.6 (64%), 9.9 (34%) | sheet only |
| Bhairon Marg | 1257 | 6.6 (71%) | 6.6 (71%) | not measured |
| Man Singh Road | 1252 | 6.6 (100%) | 6.6 (100%) | not measured |
| Sikandra Road | 1213 | 6.6 (99%) | 6.6 (99%) | not measured |
| Deshbandhu Gupta Road | 1159 | 6.6 (92%) | 9.9 (100%) | fixed |
| Outer Circle | 1152 | 13.2 (100%) | 17 (100%) | fixed |
| Shrimant Madhavrao Scindia Marg | 1079 | 6.6 (76%), 6 (17%) | 6.6 (76%), 6 (17%) | not measured |
| Middle Circle | 1018 | 3 (100%) | 9.6 (100%) | fixed |
| Ashoka Road | 1005 | 6.6 (100%) | 6.6 (100%) | sheet only |
| ITO Flyover | 992 | 10.5 (100%) | 10.5 (100%) | not measured |
| Satyagraha Marg | 959 | 6.6 (100%) | 6.6 (100%) | not measured |
| Doctor Zakir Hussain Marg | 931 | 6.6 (40%), 4 (29%), 6 (19%) | 6.6 (40%), 4 (29%), 6 (19%) | not measured |
| Ansari Road | 924 | 6.6 (100%) | 6.6 (100%) | not measured |
| Sher Shah Road | 915 | 6.6 (100%) | 6.6 (100%) | not measured |
| Pandit Ravi Shankar Shukla Lane | 900 | 6 (100%) | 6 (100%) | not measured |
| Shivaji Flyover | 872 | 6.6 (100%) | 6.6 (100%) | not measured |
| Hanuman Mandir Flyover | 830 | 3.3 (54%), 14 (46%) | 3.3 (54%), 14 (46%) | not measured |
| Purana Quila Road | 825 | 6.6 (63%), 3.3 (37%) | 6.6 (63%), 3.3 (37%) | not measured |
| Mahawat Khan Road | 823 | 6 (100%) | 6 (100%) | not measured |
| Baba Kharak Singh Marg | 765 | 6.6 (52%), 9.9 (48%) | 9.9 (100%) | fixed |
| Sansad Marg | 761 | 6.6 (26%), 9 (14%) | 6.6 (25%), 9 (14%) | sheet only |
| Nishadraj Marg | 757 | 6.6 (93%) | 6.6 (93%) | not measured |
| Firoz Shah Road | 750 | 13.2 (65%), 6.6 (35%) | 13.2 (65%), 6.6 (35%) | sheet only |
| Velodrome Road | 743 | 6.6 (100%) | 6.6 (100%) | not measured |
| Mir Dard Marg | 712 | 6 (75%), 6.6 (25%) | 6 (75%), 6.6 (25%) | not measured |
| H.C. Sen Marg | 703 | 3 (100%) | 3 (100%) | not measured |
| Main Bazar Road | 702 | 6.6 (100%) | 6.6 (100%) | checked |
| Shahjahan Road | 699 | 6.6 (62%), 4 (38%) | 6.6 (62%), 4 (38%) | not measured |
| Akbar Road | 696 | 6.6 (100%) | 6.6 (100%) | not measured |
| Connaught Lane | 670 | 6 (69%), 3 (31%) | 6 (70%), 3 (30%) | sheet only |
| Jaswant Singh Road | 667 | 6.6 (100%) | 6.6 (100%) | not measured |
| Indraprastha Marg | 661 | 9.9 (45%), 6.6 (42%) | 9.9 (45%), 6.6 (42%) | not measured |
| Mahatma Jyotirao Phule Marg | 659 | 6 (100%) | 6 (100%) | not measured |
| Jama Masjid Road | 659 | 6.6 (83%), 13.2 (17%) | 6.6 (83%), 13.2 (17%) | sheet only |
| Chelmsford Road | 655 | 6.6 (100%) | 6.6 (100%) | sheet only |
| Chitragupta Road | 644 | 6.6 (67%), 9.9 (31%) | 6.6 (67%), 9.9 (31%) | sheet only |
| Kotla Road | 642 | 6 (100%) | 6 (100%) | not measured |
| Urdu Bazaar Road | 642 | 6.6 (100%) | 6.6 (100%) | checked |
| Basant Road | 635 | 6 (93%) | 6 (93%) | not measured |
| Ballimaran | 625 | 1.8 (49%), 6 (46%) | 5.5 (100%) | fixed |
| Babar Road | 597 | 6 (100%) | 6 (100%) | not measured |
| Dakhni Rai Street | 574 | 1.8 (50%), 3.5 (36%), 1.9 (14%) | 4 (100%) | fixed |
| Tilak Gali | 572 | 6 (41%), 1.8 (33%), 2.1 (17%) | 6 (41%), 1.8 (33%), 2.1 (17%) | checked |
| State Entry Road | 569 | 3.5 (65%), 6 (35%) | 3.5 (65%), 6 (35%) | not measured |
| Fasil Road | 564 | 1.8 (29%), 3.2 (26%), 6 (23%) | 5 (34%), 3.2 (25%), 6 (22%) | fixed |
| Nai Sarak | 562 | 1.8 (53%), 6 (29%), 2.1 (18%) | 8 (100%) | fixed |
| Sachivalaya Road Flyover Ramp | 559 | 4.5 (100%) | 4.5 (100%) | not measured |
| Harish Chandra Mathur Lane | 558 | 6 (100%) | 6 (100%) | not measured |
| Indrajit Verma Marg | 557 | 6 (100%) | 6 (100%) | not measured |
| Sirkeenwalan Road | 549 | 6.6 (100%) | 6.6 (100%) | not measured |
| Inner Circle | 543 | 13 (100%) | 13 (100%) | checked |
| Sitaram Bazar Road | 538 | 6 (67%), 1.8 (17%), 3.3 (10%) | 6 (64%), 5 (20%), 1.8 (11%) | fixed |
| ITO Flyover Ramp | 534 | 4.5 (100%) | 4.5 (100%) | not measured |
| Janpath Lane | 508 | 6.6 (70%), 6 (30%) | 6.6 (70%), 6 (30%) | not measured |
| College Lane | 491 | 6 (100%) | 6 (100%) | not measured |
| Kela Ghat Marg | 479 | 6.6 (44%), 15.6 (19%), 11.1 (17%) | 6.6 (44%), 15.6 (19%), 11.1 (17%) | not measured |
| Naya Bazar Road | 466 | 6.6 (100%) | 6.6 (100%) | not measured |
| Faridkot House Lane | 455 | 6 (100%) | 6 (100%) | not measured |
| Justice Sunanda Bhandare Marg | 452 | 6 (100%) | 6 (100%) | not measured |
| Bhavbhuti Marg | 441 | 13.2 (100%) | 13.2 (100%) | not measured |
| Shaheed Bhagat Singh Marg | 429 | 6.6 (100%) | 6.6 (100%) | sheet only |
| Copernicus Lane | 427 | 6 (100%) | 6 (100%) | not measured |
| Chawri Bazar | 425 | 6.6 (100%) | 8 (100%) | fixed |
| Tagore Road | 413 | 6 (100%) | 6 (100%) | not measured |
| Hanuman Mandir Road | 396 | 6 (89%), 1.8 (11%) | 6 (89%), 1.8 (11%) | not measured |
| Atul Grove Road | 386 | 6 (96%) | 6 (96%) | not measured |
| Vakil Lane | 385 | 6 (64%), 4 (36%) | 6 (64%), 4 (36%) | not measured |
| Wali Baig St | 378 | 3 (52%), 3.5 (19%), 1.8 (18%) | 3 (52%), 3.5 (19%), 1.8 (18%) | not measured |
| Hanuman Road | 362 | 6 (100%) | 6 (100%) | not measured |
| Kartavya Path | 359 | 13.2 (100%) | 13.2 (100%) | sheet only |
| Raja Ram Kohli Marg | 356 | 6.6 (100%) | 6.6 (100%) | not measured |
| Khari Baoli Road | 355 | 6.6 (100%) | 6.6 (100%) | checked |
| Vakeel Lane | 351 | 6 (96%) | 6 (96%) | not measured |
| Shanti Desai Marg | 350 | 6.6 (100%) | 6.6 (100%) | not measured |
| Ramdwara Road | 348 | 6.6 (100%) | 6.6 (100%) | not measured |
| Jain Mandir Marg | 342 | 6 (100%) | 6 (100%) | not measured |
| Haidar Quli | 341 | 1.8 (85%), 3.2 (15%) | 1.8 (85%), 3.2 (15%) | checked |
| Jahangir Road | 338 | 6.6 (100%) | 6.6 (100%) | not measured |
| Atul Grove Lane | 334 | 6 (100%) | 6 (100%) | not measured |
| Rai Kedarnath Marg | 333 | 6.6 (100%) | 6.6 (100%) | not measured |
| Sabzi Mandi Road | 331 | 2 (50%), 1.8 (50%) | 2 (50%), 1.8 (50%) | not measured |
| Meena Bazaar | 325 | 4 (100%) | 4 (100%) | not measured |
| More Sarai Road | 317 | 6 (100%) | 6 (100%) | not measured |
| Church Mission Road | 316 | 6.6 (100%) | 6.6 (100%) | not measured |
| Basant Lane | 309 | 6 (100%) | 6 (100%) | not measured |
| Arya Nagar Road | 305 | 1.8 (40%), 6 (32%), 4 (16%) | 1.8 (40%), 6 (32%), 4 (16%) | not measured |
| Rajguru Marg | 303 | 6 (53%), 3.5 (47%) | 6 (53%), 3.5 (47%) | not measured |
| Kucha Rehman | 298 | 1.8 (64%), 2.3 (36%) | 1.8 (65%), 2.3 (35%) | not measured |
| Jaswant Singh Lane | 297 | 3.5 (100%) | 3.5 (100%) | not measured |
| Kalan Mahal Road | 296 | 3.9 (45%), 6 (40%) | 3.9 (45%), 6 (41%) | not measured |
| Arya School Lane | 294 | 6 (100%) | 6 (100%) | not measured |
| Balwant Rai Mehta Lane | 294 | 6 (100%) | 6 (100%) | not measured |
| Chaman Lal Marg | 293 | 3.3 (60%), 7.8 (40%) | 3.3 (60%), 7.8 (40%) | not measured |
| Arya Nagar Road;Sang Trashan Marg | 289 | 6 (76%), 1.8 (14%), 2.1 (10%) | 6 (75%), 1.8 (14%), 2.1 (11%) | not measured |
| Galli Number 1 | 282 | 6 (57%), 4.2 (43%) | 6 (57%), 4.2 (43%) | not measured |
| Lal Kuan Bazar | 279 | 6.6 (100%) | 9 (100%) | fixed |
| Galli Number 2 | 276 | 1.8 (94%) | 1.8 (94%) | not measured |
| Arakashan Road | 276 | 6 (100%) | 9 (100%) | fixed |
| Hailey Road | 276 | 6 (100%) | 6 (100%) | not measured |
| Lothiyan Road | 274 | 6.6 (100%) | 6.6 (100%) | not measured |
| گاندھی گلی | 272 | 1.8 (100%) | 1.8 (100%) | not measured |
| ब्रजमोहन मार्ग | 263 | 6 (59%), 1.8 (33%) | 6 (59%), 1.8 (33%) | not measured |
| Hailey Lane | 260 | 6 (87%), 3.2 (13%) | 6 (87%), 3.2 (13%) | not measured |
| Chel Puri | 255 | 1.8 (67%), 6 (24%) | 1.8 (67%), 6 (24%) | checked |
| Tilak Lane | 255 | 6 (100%) | 6 (100%) | not measured |
| Dariba Kalan | 252 | 6 (81%), 2.3 (19%) | 6 (81%), 2.3 (19%) | not measured |
| Gali Number 6 | 249 | 2.7 (57%), 2.5 (38%) | 2.7 (57%), 2.5 (38%) | not measured |
| Bhagwan Das Lane | 246 | 3.5 (100%) | 3.5 (100%) | not measured |
| Esplande Road | 244 | 3 (100%) | 3 (100%) | not measured |
| Ghata Masjid Road | 244 | 6.6 (100%) | 6.6 (100%) | not measured |
| Barron Road | 243 | 6 (100%) | 6 (100%) | not measured |
| Pahadi Bhojla | 243 | 1.8 (36%), 2 (33%), 6 (31%) | 1.8 (36%), 2 (33%), 6 (31%) | not measured |
| Pandara Road | 243 | 6.6 (100%) | 6.6 (100%) | not measured |
| Gali Shahtara | 241 | 2.9 (44%), 1.8 (32%), 2.2 (24%) | 2.9 (44%), 1.8 (32%), 2.2 (24%) | not measured |
| Medical Association Road | 241 | 6 (89%), 3.9 (11%) | 6 (89%), 3.9 (11%) | not measured |
| Galli Number 4 | 238 | 6 (52%), 2.7 (48%) | 6 (52%), 2.7 (48%) | not measured |
| School Lane | 237 | 3 (100%) | 3 (100%) | not measured |
| Nalwa Street | 233 | 6 (100%) | 6 (100%) | not measured |
| Galli Number 3 | 232 | 1.8 (58%), 6 (42%) | 1.8 (58%), 6 (42%) | not measured |
| Phatak Karor | 224 | 1.8 (100%) | 1.8 (100%) | not measured |
| Gali Leshwan | 222 | 3.2 (47%), 1.8 (37%), 6 (17%) | 3.2 (47%), 1.8 (37%), 6 (17%) | not measured |
| Swami Vivekanada Road | 221 | 4 (100%) | 4 (100%) | not measured |
| Gali Loharan | 221 | 3.5 (77%), 3 (23%) | 3.5 (77%), 3 (23%) | not measured |
| India Connaught Lane;Tolstoy Lane | 220 | 3.5 (100%) | 3.5 (100%) | not measured |
| Gali Ahar | 220 | 6 (100%) | 6 (100%) | not measured |
| Sir Sayed Ahmed Road | 216 | 4 (64%), 1.8 (21%), 6 (12%) | 4 (64%), 1.8 (21%), 6 (12%) | not measured |
| Jantar Mantar Road | 215 | 6 (100%) | 6 (100%) | not measured |
| Fire Brigade Lane | 212 | 6 (100%) | 6 (100%) | not measured |
| Tansen Marg | 209 | 6.6 (100%) | 6.6 (100%) | not measured |
| Dayanand Road | 207 | 6 (64%), 4.4 (36%) | 6 (64%), 4.4 (36%) | not measured |
| Gali Roop Narayan | 205 | 1.8 (60%), 6 (40%) | 1.8 (60%), 6 (40%) | not measured |
| Bangla Sahib Road | 200 | 6.6 (100%) | 6.6 (100%) | not measured |
| Bagh Diwar | 200 | 2.4 (53%), 1.8 (27%), 2.2 (20%) | 2.4 (53%), 1.8 (27%), 2.2 (20%) | not measured |
| Tolstoy Lane | 199 | 6 (100%) | 6 (100%) | not measured |
| Bharat Ram Road | 197 | 6 (96%) | 6 (96%) | not measured |
| Gali Arya Samaj | 195 | 6 (69%), 1.8 (31%) | 6 (69%), 1.8 (31%) | not measured |
| Gali Bandook Wali | 195 | 1.8 (100%) | 1.8 (100%) | not measured |
| Naya Bans Road | 191 | 6.6 (100%) | 6.6 (100%) | not measured |
| Ram Nagar Street | 189 | 6 (100%) | 6 (100%) | not measured |
| Matia Mahal | 188 | 3.3 (48%), 2.5 (32%), 2 (20%) | 5 (100%) | fixed |
| Galli Number 5 | 186 | 2 (63%), 1.8 (37%) | 2 (56%), 1.8 (44%) | not measured |
| टोडरमल रोड | 185 | 6 (100%) | 6 (100%) | not measured |
| Nabi Karim Road | 184 | 2.6 (58%), 4.2 (42%) | 2.6 (58%), 4.2 (42%) | not measured |
| Maliwara | 184 | 6 (54%), 2.3 (28%), 1.8 (17%) | 6 (54%), 2.3 (28%), 1.8 (18%) | not measured |
| Todarmal Lane | 183 | 6 (100%) | 6 (100%) | not measured |
| Raja Bazar Road | 183 | 6 (100%) | 6 (100%) | not measured |
| Galli Number 6 | 176 | 6 (70%), 3 (30%) | 6 (70%), 3 (30%) | not measured |
| Gali Kucha Pati Ram | 176 | 1.8 (49%), 2.7 (34%), 6 (17%) | 1.8 (49%), 2.7 (34%), 6 (17%) | not measured |
| Hanuman Lane | 176 | 4.1 (100%) | 4.1 (100%) | not measured |
| sneha | 174 | 1.8 (91%) | 1.8 (91%) | not measured |
| Geeta Colony Road Flyover | 169 | 6.6 (100%) | 6.6 (100%) | not measured |
| Grand Trunk Road | 168 | 6.6 (100%) | 6.6 (100%) | not measured |
| Gali Number 5 | 167 | 3.5 (83%), 1.8 (17%) | 3.5 (83%), 1.8 (17%) | not measured |
| Turkman Road | 165 | 6 (100%) | 6 (100%) | not measured |
| Tilak Bazar | 164 | 6 (63%), 1.9 (37%) | 6 (63%), 1.9 (37%) | not measured |
| Doctor Rajendra Prasad Road | 164 | 6.6 (100%) | 6.6 (100%) | not measured |
| Mori Gate Road | 164 | 6.6 (100%) | 6.6 (100%) | not measured |
| Katra Bariyan | 162 | 6.6 (100%) | 6.6 (100%) | not measured |
| Gali Chandi Wali | 156 | 3.5 (100%) | 3.5 (100%) | not measured |
| Sarak Prem Narain | 152 | 6 (65%), 1.8 (35%) | 6 (64%), 1.8 (36%) | not measured |
| Ganj Mir Khan | 151 | 1.8 (100%) | 1.8 (100%) | not measured |
| Gali Shankar | 151 | 6 (47%), 2.3 (20%), 1.8 (20%) | 6 (47%), 2.3 (20%), 1.8 (20%) | not measured |
| Bohra Kabrastan Road | 150 | 6 (100%) | 6 (100%) | not measured |
| Gali Kucha Sharif Beg | 149 | 2.6 (88%) | 2.6 (88%) | not measured |
| Gali Number 11 | 148 | 2.5 (66%), 3 (34%) | 2.5 (66%), 3 (34%) | not measured |
| Kinari Bazar | 146 | 3.8 (24%), 2.1 (23%), 2.8 (14%) | 3.8 (24%), 2.1 (23%), 2.8 (14%) | not measured |
| Lakshmi Narayan Street | 146 | 6 (89%), 1.8 (11%) | 6 (89%), 1.8 (11%) | not measured |
| Safdar Hashmi Marg | 145 | 6 (93%) | 6 (93%) | not measured |
| Chipwara Khurd | 141 | 1.8 (62%), 6 (27%), 2.3 (11%) | 1.8 (62%), 6 (27%), 2.3 (11%) | not measured |
| Chata Shahji Ka | 138 | 6 (57%), 1.9 (43%) | 6 (57%), 1.9 (43%) | not measured |
| Gali Razia Begum | 137 | 3.5 (100%) | 3.5 (100%) | not measured |
| Radial Road 1 | 137 | 9.9 (100%) | 9.9 (100%) | checked |
| Union Public Service Commission Lane | 135 | 3.5 (100%) | 3.5 (100%) | not measured |
| Sikandra Lane | 135 | 6 (100%) | 6 (100%) | not measured |
| Radial Road 4 | 134 | 9.9 (100%) | 13 (100%) | fixed |
| Galli Number 7 | 133 | 1.8 (75%), 2.8 (16%) | 1.8 (75%), 2.8 (16%) | not measured |
| Gali Beri Wali | 132 | 1.8 (100%) | 1.8 (100%) | not measured |
| Radial Road 7 | 132 | 6.6 (100%) | 10.8 (100%) | fixed |
| Gali Kundewalan | 131 | 6 (69%), 1.8 (31%) | 6 (68%), 1.8 (32%) | not measured |
| Radial Road 6 | 129 | 6.6 (100%) | 11.1 (100%) | fixed |
| Maulana Azad Road | 128 | 6.6 (100%) | 6.6 (100%) | not measured |
| Radial Road 5 | 128 | 9.9 (100%) | 10.8 (100%) | fixed |
| Idgah Road | 127 | 6.6 (100%) | 6.6 (100%) | not measured |
| Galli Number 8 | 126 | 1.8 (100%) | 1.8 (100%) | not measured |
| Gali Than Singh | 124 | 4.1 (64%), 3.7 (30%) | 4.1 (64%), 3.7 (29%) | not measured |
| Radial Road 2 | 124 | 14.4 (91%) | 14.4 (91%) | checked |
| Katra Neel | 124 | 6 (100%) | 6 (100%) | not measured |
| Chipwara Kalan | 120 | 6 (29%), 3.1 (24%), 1.9 (19%) | 6 (29%), 3.1 (24%), 1.9 (19%) | not measured |
| Radial Road 3 | 119 | 6.6 (100%) | 10.5 (100%) | fixed |
| Suiwalan | 118 | 3.3 (100%) | 3.3 (100%) | not measured |
| hanuman lane | 115 | 1.8 (77%), 6 (23%) | 1.8 (77%), 6 (23%) | not measured |
| Gali Sushila | 114 | 1.8 (86%), 6 (14%) | 1.8 (86%), 6 (14%) | not measured |
| Shri Barada Ukil Marg | 113 | 6 (100%) | 6 (100%) | not measured |
| Kucha Seth | 113 | 1.8 (100%) | 1.8 (100%) | not measured |
| DD Vashisht marg | 110 | 3.5 (100%) | 3.5 (100%) | not measured |
| Central Lane | 110 | 6 (88%), 3.3 (12%) | 6 (88%), 3.3 (12%) | not measured |
| Galli Number 10 | 109 | 1.8 (100%) | 1.8 (100%) | not measured |
| Gali Nai Basti | 105 | 1.8 (82%), 6 (18%) | 1.8 (82%), 6 (18%) | not measured |
| S1 | 100 | 5 (100%) | 5 (100%) | not measured |
| Bazar Lane | 97 | 6 (100%) | 6 (100%) | not measured |
| Gali Taksalian | 94 | 1.8 (100%) | 1.8 (100%) | not measured |
| Gali Shanti | 94 | 1.8 (77%), 6 (16%) | 1.8 (77%), 6 (16%) | not measured |
| Gali Neela Wali | 91 | 2.6 (52%), 1.8 (48%) | 2.6 (52%), 1.8 (48%) | not measured |
| Gali Ghanteshwar | 88 | 3.5 (80%), 1.8 (20%) | 3.5 (80%), 1.8 (20%) | not measured |
| Galli Number 9 | 88 | 1.8 (100%) | 1.8 (100%) | not measured |
| Ram Lal Chandhok Marg | 88 | 6.6 (100%) | 6.6 (100%) | not measured |
| Phatak Teliyan | 87 | 1.8 (84%), 2 (16%) | 1.8 (84%), 2 (16%) | not measured |
| Gali Kastoori | 83 | 6 (100%) | 6 (100%) | not measured |
| Gali Raja Agrasen | 82 | 6 (100%) | 6 (100%) | not measured |
| Mohalla Qabristan | 81 | 6 (63%), 1.9 (37%) | 6 (63%), 1.9 (37%) | not measured |
| Wakilpura | 80 | 6 (52%), 2.7 (48%) | 6 (52%), 2.7 (48%) | not measured |
| Dayanand Anglo Vedic Aram Bagh Road | 79 | 6.6 (100%) | 6.6 (100%) | not measured |
| Gali Dharamshala | 79 | 6 (100%) | 6 (100%) | not measured |
| Rotary Number 5 | 78 | 6.6 (100%) | 6.6 (100%) | not measured |
| Jhandewalan Road | 78 | 6 (97%) | 6 (97%) | not measured |
| Multani Dhanda | 77 | 6 (100%) | 6 (100%) | not measured |
| Jai Singh Road | 77 | 13.2 (100%) | 13.2 (100%) | not measured |
| چاندنی چوک | 76 | 3 (100%) | 3 (100%) | not measured |
| ram lal Chandhok Marg | 75 | 6 (100%) | 6 (100%) | not measured |
| Chatta Bhawani Shankar | 71 | 6 (100%) | 6 (100%) | not measured |
| Gali Talliya Lalita Prasad Marg | 71 | 1.8 (100%) | 1.8 (100%) | not measured |
| Gali Jitendra | 68 | 2.1 (100%) | 2.1 (100%) | not measured |
| Gali Kucha Akil Khan | 65 | 6 (100%) | 6 (100%) | not measured |
| rotary no 15 | 65 | 6.6 (100%) | 6.6 (100%) | not measured |
| Bazar Gulian | 65 | 4.5 (57%), 1.8 (43%) | 4.5 (57%), 1.8 (43%) | not measured |
| Bassant Lane | 63 | 3.5 (100%) | 3.5 (100%) | not measured |
| Sadar Thana Marg | 61 | 6.6 (97%) | 6.6 (97%) | not measured |
| Mandi House Chowk | 57 | 6.6 (100%) | 6.6 (100%) | not measured |
| rotary no 4 | 56 | 6.6 (100%) | 6.6 (100%) | not measured |
| Gali Darzi Wali | 54 | 3.4 (100%) | 3.4 (100%) | not measured |
| Jogiwara | 53 | 6 (84%), 3.5 (16%) | 6 (84%), 3.5 (16%) | not measured |
| Ramrakha Bahl Chowk | 52 | 6.6 (100%) | 6.6 (100%) | not measured |
| Gali Bhojpura | 52 | 1.8 (100%) | 1.8 (100%) | not measured |
| Katara Nawab | 51 | 3.5 (100%) | 3.5 (100%) | not measured |
| Underpass | 49 | 4.5 (100%) | 4.5 (100%) | not measured |
| Maharaj Agarsen Road | 47 | 6.6 (100%) | 6.6 (100%) | not measured |
| Paranthe Wali Gali | 46 | 1.8 (100%) | 1.8 (100%) | not measured |
| Gali Dispensary Wali | 45 | 6 (100%) | 6 (100%) | not measured |
| Gali Tabela Bala Prasad | 44 | 2.7 (57%), 6 (43%) | 2.7 (57%), 6 (43%) | not measured |
| Gandhi Gali | 43 | 6 (78%), 1.8 (22%) | 6 (78%), 1.8 (22%) | not measured |
| Shankar Gali | 43 | 2.9 (100%) | 2.9 (100%) | not measured |
| Inderprastha Marg | 42 | 6.6 (100%) | 6.6 (100%) | not measured |
| Bahadurgarh Road | 42 | 6.6 (100%) | 6.6 (100%) | not measured |
| Gali Bajrang Bali | 41 | 1.8 (75%), 6 (25%) | 1.8 (75%), 6 (25%) | not measured |
| Gali Bishan Swaroop | 39 | 1.8 (100%) | 1.8 (100%) | not measured |
| Ganesh Bazaar | 36 | 2.6 (58%), 1.9 (22%), 1.8 (20%) | 2.6 (58%), 1.9 (22%), 1.8 (20%) | not measured |
| Gali Jatwara | 33 | 1.9 (100%) | 1.9 (100%) | not measured |
| Nai Basti | 31 | 1.8 (100%) | 1.8 (100%) | not measured |
| Moti Bazar | 30 | 6 (100%) | 6 (100%) | not measured |
| Gali Jazam Puria | 29 | 3.5 (100%) | 3.5 (100%) | not measured |
| Katara Sheikh Ranjha | 27 | 3.5 (100%) | 3.5 (100%) | not measured |
| Gali Sudama | 27 | 6 (100%) | 6 (100%) | not measured |
| Hauz Kazi Chowk | 26 | 6.6 (100%) | 6.6 (100%) | not measured |
| Gali No. 12 | 25 | 6 (100%) | 6 (100%) | not measured |
| The Colonnade | 24 | 3.5 (100%) | 3.5 (100%) | not measured |
| Kucha Julla | 24 | 6 (100%) | 6 (100%) | not measured |
| Geeta Colony Road Flyover Ramp | 22 | 7 (100%) | 7 (100%) | not measured |
| Gali Phool Bakkal | 21 | 3.5 (100%) | 3.5 (100%) | not measured |
| Saat Ghara | 21 | 1.8 (100%) | 1.8 (100%) | not measured |
| Krishna Gali | 19 | 3.5 (100%) | 3.5 (100%) | not measured |
| Pan Mandi | 19 | 6 (100%) | 6 (100%) | not measured |
| Gali Pipal Wali | 19 | 6 (100%) | 6 (100%) | not measured |
| Abul Fazal Marg | 18 | 6 (100%) | 6 (100%) | not measured |
| Chhe Ghara | 18 | 1.8 (100%) | 1.8 (100%) | not measured |
| Gali Dilsukh Rai Khazanchi | 18 | 3.5 (100%) | 3.5 (100%) | not measured |
| Gali Mem Wali | 17 | 1.8 (100%) | 1.8 (100%) | not measured |
| Gali Thatheran | 16 | 3.5 (100%) | 3.5 (100%) | not measured |
| Ramakrishna Ashram Marg | 16 | 9.9 (100%) | 9.9 (100%) | not measured |
| Connaught High Street | 16 | 3.5 (100%) | 3.5 (100%) | not measured |
| Kishan Market | 15 | 3.5 (100%) | 3.5 (100%) | not measured |
| Katara Qazi | 15 | 3.5 (100%) | 3.5 (100%) | not measured |
| Tilak Road | 14 | 9.9 (100%) | 9.9 (100%) | not measured |
| Indra Prasth Marg | 13 | 6.6 (100%) | 6.6 (100%) | not measured |
| Sita Road | 11 | 6 (100%) | 6 (100%) | not measured |
| Desh Bandhu Gupta Road | 10 | 6.6 (100%) | 6.6 (100%) | not measured |
| Gali Shiv Mandir | 10 | 3.5 (100%) | 3.5 (100%) | not measured |
| Phatak Badwalan | 9 | 3.5 (100%) | 3.5 (100%) | not measured |
| Doctor Dineshnandini Dalmia Chowk | 7 | 6.6 (65%), 9.9 (35%) | 6.6 (65%), 9.9 (35%) | not measured |
