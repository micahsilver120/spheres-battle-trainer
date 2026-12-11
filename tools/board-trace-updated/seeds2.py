# Territories read from the original board. (id, name, value, oil, poi, capital, x, y)
# x, y are in the 1600-wide preview; multiplied by 1.25 for the 2000-wide work image.
RAW = '''
alaska|Alaska|1|oil||| 150 130
nwt|Northwest Territories|1||poi|| 265 128
alberta|Alberta|1|oil||| 245 205
quebec|Quebec|2||||Ottawa 430 205
northwest|Northwest|1||poi|| 225 288
westcoast|West Coast|3|||| 155 335
greatlakes|Great Lakes|3|||| 335 320
southwest|South West|2|oil||| 215 375
eastcoast|East Coast|2||||Washington 290 375
mexico|Mexico|3|oil|||Mexico City 160 452
cuba|Cuba|1||poi|| 335 508
panama|Panama|1||poi|| 240 578
colombia|Colombia|1|||| 318 657
venezuela|Venezuela|1|oil||| 400 630
peru|Peru|1|||| 340 775
brazil|Brazil|4|oil|||Brasilia 420 755
argentina|Argentina|1||poi|| 420 875
iceland|Iceland|1||poi|| 557 73
uk|UK|4|oil|||London 580 150
scandinavia|Scandinavia|2|oil||| 708 95
finland|Finland|1||poi|| 800 75
germany|Germany|5||||Berlin 660 245
france|France|3|||| 612 300
spain|Spain|2||poi|| 545 400
austria|Austria|2|||| 730 285
baltics|Baltics|1|||| 835 180
poland|Poland|2||||Warsaw 755 222
ukraine|Ukraine|2||poi|| 845 258
romania|Romania|1|oil||| 790 305
italy|Italy|2||poi|| 678 330
greece|Greece|2|||| 765 375
turkey|Turkey|3||||Ankara 858 358
central|Central|3||||Moscow 870 115
volga|Volga|2|oil||| 920 215
urals|Urals|1|oil||| 1000 122
siberia|Siberia|1|||| 1155 115
fareast|Far East|1|oil||| 1330 125
kazakhstan|Kazakhstan|1|oil|||Astana 1060 240
uzbekistan|Uzbekistan|1|||| 1105 292
turkmenistan|Turkmenistan|1||poi|| 995 335
tibet|Tibet|1|oil||| 1195 340
zhongyuan|Zhongyuan|6||||Beijing 1300 345
manchuria|Manchuria|2|||| 1345 270
nkorea|North Korea|1||poi|| 1405 272
lingnan|Lingnan|3|||| 1345 430
skorea|South Korea|3|||| 1420 352
japan|Japan|4||||Tokyo 1480 335
taiwan|Taiwan|2||poi|| 1410 475
syria|Syria|1|||| 893 400
israel|Israel|2||poi|| 865 440
iraq|Iraq|1|oil||| 942 440
iran|Iran|2|oil|||Tehran 1020 415
afghanistan|Afghanistan|1||poi|| 1095 385
pakistan|Pakistan|2|||| 1130 440
saudi|Saudi Arabia|2|oil|||Riyadh 950 537
uae|U.A.E.|1|oil||| 1048 518
yemen|Yemen|1|||| 957 597
india|India|7||||New Delhi 1170 500
burma|Burma|2|||| 1250 450
thailand|Thailand|1|||| 1290 500
vietnam|Vietnam|2||poi|| 1350 535
philippines|Philippines|1||poi|| 1450 627
indonesia|Indonesia|2|oil|||Jakarta 1340 715
newguinea|New Guinea|1||poi|| 1465 745
morocco|Morocco|1||poi|| 548 565
algeria|Algeria|1|oil||| 635 530
libya|Libya|1|oil||| 735 530
egypt|Egypt|2||||Cairo 825 570
ivorycoast|Ivory Coast|1|||| 595 655
nigeria|Nigeria|2|oil|||Abuja 685 655
congo|Congo|1||poi|| 775 735
ethiopia|Ethiopia|1|||| 885 680
mozambique|Mozambique|1||poi|| 870 800
angola|Angola|1|oil||| 770 830
southafrica|South Africa|2||||Pretoria 760 905
madagascar|Madagascar|1||poi|| 920 890
wau|Western Australia|1|oil||| 1315 885
nsw|New South Wales|3||||Canberra 1385 880
nz|New Zealand|1||poi|| 1430 965
'''
SEEDS = []
for line in RAW.strip().splitlines():
    a, xy = line.rsplit(' ', 2)[0], line.rsplit(' ', 2)[1:]
    p = a.split('|'); tid, name, val, oil, poi, cap = p[0], p[1], p[2], p[3], p[4], p[-1]
    SEEDS.append(dict(id=tid, name=name, value=int(val), oil=oil == 'oil', poi=poi == 'poi',
                      capital=cap.strip() or None, x=round(int(xy[0]) * 1.25), y=round(int(xy[1]) * 1.25)))
NEUTRAL = [(680, 600), (1255, 240), (1135, 300)]
NEUTRAL = [(round(x * 1.25), round(y * 1.25)) for x, y in NEUTRAL]

# Printed name label positions (1600-wide preview), used as extra growth start points.
_LBL = '''alaska 160 152|nwt 270 148|alberta 252 232|quebec 388 236|northwest 222 308|westcoast 147 372|greatlakes 293 330
southwest 218 398|eastcoast 290 401|mexico 185 507|cuba 373 502|panama 220 550|colombia 320 683|venezuela 425 668
peru 356 806|brazil 450 808|argentina 423 898|iceland 597 75|uk 603 177|scandinavia 700 130|finland 797 107
germany 667 268|france 615 327|spain 560 423|austria 730 302|baltics 835 203|poland 788 240|ukraine 857 275
romania 785 336|italy 686 364|greece 742 348|turkey 897 367|central 912 113|volga 935 239|urals 1003 148
siberia 1158 148|fareast 1335 158|kazakhstan 1128 247|uzbekistan 1058 288|turkmenistan 1052 335|tibet 1205 367
zhongyuan 1328 376|manchuria 1338 294|nkorea 1392 302|lingnan 1346 456|skorea 1422 407|japan 1466 314
taiwan 1403 524|syria 914 403|israel 864 471|iraq 946 463|iran 1023 438|afghanistan 1092 411|pakistan 1090 461
saudi 915 492|uae 1048 542|yemen 980 570|india 1166 528|burma 1248 486|thailand 1290 523|vietnam 1342 571
philippines 1485 587|indonesia 1332 787|newguinea 1478 716|morocco 550 585|algeria 640 551|libya 737 553
egypt 827 607|ivorycoast 596 677|nigeria 714 702|congo 774 759|ethiopia 887 710|mozambique 853 770|angola 773 855
southafrica 771 935|madagascar 908 947|wau 1312 909|nsw 1379 940|nz 1432 1003'''
LABELS = {}
for item in _LBL.replace('\n', '|').split('|'):
    k, x, y = item.split()
    LABELS[k] = (round(int(x) * 1.25), round(int(y) * 1.25))

# Extra points (preview coords) for territories made of several islands.
EXTRA = {k: [(round(x * 1.25), round(y * 1.25)) for x, y in v] for k, v in {
    'japan': [(1472, 410), (1480, 255), (1462, 395)],
}.items()}
