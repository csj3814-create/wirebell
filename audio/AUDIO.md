# 녹음 악기 목록

게임오버 뒤 "내 연주 듣기"에서 재즈, 왈츠, 보사노바, 로파이가 쓰는 소리다. 원본은 모두 **CC0 1.0**(표시 의무 없음, 자유 이용).

| 파일 | 내용 | 크기 |
|---|---|---|
| `st.mp3` | 피아노 (스테레오 44.1 kHz) | 993,889 B |
| `mo.mp3` | 비브라폰, 베이스, 드럼 (모노 44.1 kHz) | 1,428,478 B |
| `room.wav` | 같은 드럼을 친 방의 울림에서 만든 잔향 | 132,344 B |

어느 음이 파일의 어디에 있는지는 `index.html`의 `REC.man`에 있다: `[묶음, 시작 초, 길이, 음높이, 세기 층, 소리 나기까지 초]`.

**파일을 바꾸면 `REC.man`도 함께 바꾸고 파일 이름을 새로 지을 것.** 서비스 워커가 옛 파일을 먼저 내주기 때문에 같은 이름으로 바꾸면 자리가 어긋난다.

다듬은 방법: 소리 앞의 빈 곳을 자르고, 끝을 서서히 줄이고, 실제 음높이를 재서 기록하고, 좌우 폭을 좁히고, 악기별 크기를 맞춘 뒤 악기 묶음 두 개로 이어 MP3로 저장했다.

## 원본 녹음

### 그랜드 피아노(가와이) (24개)

VCSL, Versilian Studios, CC0 1.0, https://github.com/sgossner/VCSL

`GPiano_sus_E2_v2_rr1_Player.wav`, `GPiano_sus_E2_v3_rr1_Player.wav`, `GPiano_sus_E2_v4_rr1_Player.wav`, `GPiano_sus_G#2_v2_rr1_Player.wav`, `GPiano_sus_G#2_v3_rr1_Player.wav`, `GPiano_sus_G#2_v4_rr1_Player.wav`, `GPiano_sus_C3_v2_rr1_Player.wav`, `GPiano_sus_C3_v3_rr1_Player.wav`, `GPiano_sus_C3_v4_rr1_Player.wav`, `GPiano_sus_E3_v2_rr1_Player.wav`, `GPiano_sus_E3_v3_rr1_Player.wav`, `GPiano_sus_E3_v4_rr1_Player.wav`, `GPiano_sus_G#3_v2_rr1_Player.wav`, `GPiano_sus_G#3_v3_rr1_Player.wav`, `GPiano_sus_G#3_v4_rr1_Player.wav`, `GPiano_sus_C4_v2_rr1_Player.wav`, `GPiano_sus_C4_v3_rr1_Player.wav`, `GPiano_sus_C4_v4_rr1_Player.wav`, `GPiano_sus_E4_v2_rr1_Player.wav`, `GPiano_sus_E4_v3_rr1_Player.wav`, `GPiano_sus_E4_v4_rr1_Player.wav`, `GPiano_sus_G#4_v2_rr1_Player.wav`, `GPiano_sus_G#4_v3_rr1_Player.wav`, `GPiano_sus_G#4_v4_rr1_Player.wav`

### 비브라폰, 여린 타건 (9개)

VCSL, Versilian Studios, CC0 1.0, https://github.com/sgossner/VCSL

`Vibes_soft_F2_v1_rr1_Main.wav`, `Vibes_soft_A2_v1_rr1_Main.wav`, `Vibes_soft_G3_v1_rr1_Main.wav`, `Vibes_soft_B3_v1_rr1_Main.wav`, `Vibes_soft_D4_v1_rr1_Main.wav`, `Vibes_soft_F4_v1_rr1_Main.wav`, `Vibes_soft_A4_v1_rr1_Main.wav`, `Vibes_soft_C5_v1_rr1_Main.wav`, `Vibes_soft_E5_v1_rr1_Main.wav`

### 더블베이스 피치카토 (29개)

dsmolken.double-bass, D. Smolken, CC0 1.0, https://github.com/sfzinstruments/dsmolken.double-bass

`pizz_g1_ma.wav`, `pizz_g1_mb.wav`, `pizz_g1_mc.wav`, `pizz_g1_fa.wav`, `pizz_g1_fb.wav`, `pizz_g1_fc.wav`, `pizz_bb1_ma.wav`, `pizz_bb1_mb.wav`, `pizz_bb1_fa.wav`, `pizz_bb1_fb.wav`, `pizz_bb1_fc.wav`, `pizz_d2_ma.wav`, `pizz_d2_mb.wav`, `pizz_d2_mc.wav`, `pizz_d2_fa.wav`, `pizz_d2_fb.wav`, `pizz_d2_fc.wav`, `pizz_f2_ma.wav`, `pizz_f2_mb.wav`, `pizz_f2_mc.wav`, `pizz_f2_fa.wav`, `pizz_f2_fb.wav`, `pizz_f2_fc.wav`, `pizz_a2_ma.wav`, `pizz_a2_mb.wav`, `pizz_a2_mc.wav`, `pizz_a2_fa.wav`, `pizz_a2_fb.wav`, `pizz_a2_fc.wav`

### 라이드 심벌 (12개)

Swirly Drums, Karoryfer, CC0 1.0, https://github.com/sfzinstruments/karoryfer.swirly-drums

`ride_vl3_rr1.wav`, `ride_vl3_rr2.wav`, `ride_vl3_rr3.wav`, `ride_vl3_rr4.wav`, `ride_vl7_rr1.wav`, `ride_vl7_rr2.wav`, `ride_vl7_rr3.wav`, `ride_vl7_rr4.wav`, `ride_vl11_rr1.wav`, `ride_vl11_rr2.wav`, `ride_vl11_rr3.wav`, `ride_vl11_rr4.wav`

### 하이햇(발) (8개)

Swirly Drums, Karoryfer, CC0 1.0, https://github.com/sfzinstruments/karoryfer.swirly-drums

`hh_foot_vl3_rr1.wav`, `hh_foot_vl3_rr2.wav`, `hh_foot_vl3_rr3.wav`, `hh_foot_vl3_rr4.wav`, `hh_foot_vl7_rr1.wav`, `hh_foot_vl7_rr2.wav`, `hh_foot_vl7_rr3.wav`, `hh_foot_vl7_rr4.wav`

### 킥(여리게) (12개)

Swirly Drums, Karoryfer, CC0 1.0, https://github.com/sfzinstruments/karoryfer.swirly-drums

`marching_kick_vl6_rr1_reso.wav`, `marching_kick_vl6_rr2_reso.wav`, `marching_kick_vl6_rr3_reso.wav`, `marching_kick_vl6_rr4_reso.wav`, `marching_kick_vl10_rr1_reso.wav`, `marching_kick_vl10_rr2_reso.wav`, `marching_kick_vl10_rr3_reso.wav`, `marching_kick_vl10_rr4_reso.wav`, `marching_kick_vl14_rr1_reso.wav`, `marching_kick_vl14_rr2_reso.wav`, `marching_kick_vl14_rr3_reso.wav`, `marching_kick_vl14_rr4_reso.wav`

### 스네어(브러시처럼 여리게) (16개)

Swirly Drums, Karoryfer, CC0 1.0, https://github.com/sfzinstruments/karoryfer.swirly-drums

`snare_hit_vl2_rr1_top.wav`, `snare_hit_vl2_rr2_top.wav`, `snare_hit_vl2_rr3_top.wav`, `snare_hit_vl2_rr4_top.wav`, `snare_hit_vl4_rr1_top.wav`, `snare_hit_vl4_rr2_top.wav`, `snare_hit_vl4_rr3_top.wav`, `snare_hit_vl4_rr4_top.wav`, `snare_hit_vl6_rr1_top.wav`, `snare_hit_vl6_rr2_top.wav`, `snare_hit_vl6_rr3_top.wav`, `snare_hit_vl6_rr4_top.wav`, `snare_hit_vl8_rr1_top.wav`, `snare_hit_vl8_rr2_top.wav`, `snare_hit_vl8_rr3_top.wav`, `snare_hit_vl8_rr4_top.wav`

### 브러시로 젓는 소리 (4개)

Swirly Drums, Karoryfer, CC0 1.0, https://github.com/sfzinstruments/karoryfer.swirly-drums

`stir_dl2_rr1.wav`, `stir_dl2_rr2.wav`, `stir_dl2_rr3.wav`, `stir_dl2_rr4.wav`

### 비브라폰, 센 타건 (9개)

VCSL, Versilian Studios, CC0 1.0, https://github.com/sgossner/VCSL

`Vibes_soft_A2_v2_rr1_Main.wav`, `Vibes_soft_C3_v2_rr1_Main.wav`, `Vibes_soft_E3_v2_rr1_Main.wav`, `Vibes_soft_G3_v2_rr1_Main.wav`, `Vibes_soft_B3_v2_rr1_Main.wav`, `Vibes_soft_D4_v2_rr1_Main.wav`, `Vibes_soft_F4_v2_rr1_Main.wav`, `Vibes_soft_A4_v2_rr1_Main.wav`, `Vibes_soft_C5_v2_rr1_Main.wav`

### 방 울림

Swirly Drums, Karoryfer, CC0 1.0, https://github.com/sfzinstruments/karoryfer.swirly-drums 의 방 마이크 녹음에서 만들었다.
