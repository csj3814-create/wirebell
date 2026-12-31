# 녹음 악기 목록

게임오버 뒤 "내 연주 듣기"에서 재즈, 왈츠, 보사노바, 로파이, 국악, 오케스트라가 쓰는 소리다. 고른 장르에 필요한 파일만 받는다.

- 국악(`gugak.mp3`)의 원본은 국립국악원의 **공공누리 제1유형**(출처표시, 상업적 이용과 변경 가능)이다. **이 소리가 울리는 화면에는 출처를 꼭 보여야 한다** — `index.html`의 `#stage-src`. 지우지 말 것.
- 나머지 원본은 모두 **CC0 1.0**(표시 의무 없음, 자유 이용).

| 파일 | 내용 | 크기 |
|---|---|---|
| `st.mp3` | 피아노 (스테레오 44.1 kHz) | 993,889 B |
| `mo.mp3` | 비브라폰, 베이스, 드럼 (모노 44.1 kHz) | 1,428,478 B |
| `room.wav` | 같은 드럼을 친 방의 울림에서 만든 잔향 | 132,344 B |
| `gugak.mp3` | 가야금, 거문고, 대금, 아쟁, 장구, 용고, 꽹과리, 징 (모노 44.1 kHz) | 1,518,804 B |
| `orch.mp3` | 현악 합주, 호른, 하프, 팀파니, 작은북, 심벌, 트라이앵글 (스테레오 44.1 kHz) | 2,539,982 B |

어느 음이 파일의 어디에 있는지는 `index.html`의 `REC.man`에 있다: `[묶음, 시작 초, 길이, 음높이, 세기 층, 소리 나기까지 초, 미리 시작하는 초]`.

**파일을 바꾸면 `REC.man`도 함께 바꾸고 파일 이름을 새로 지을 것.** 서비스 워커가 옛 파일을 먼저 내주기 때문에 같은 이름으로 바꾸면 자리가 어긋난다.

다듬은 방법: 소리 앞의 빈 곳을 자르고, 끝을 서서히 줄이고, 실제 음높이를 재서 기록하고, 좌우 폭을 좁히고, 악기별 크기를 맞춘 뒤 악기 묶음별로 이어 MP3로 저장했다.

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

### 산조가야금 (2개)

국립국악원 국악기 디지털 음원(단음), 공공누리 제1유형, https://www.gugak.go.kr/digitaleum/front/monotone/list.do (2026-12-31 받음)

`sanjo_gayageum_sus_loud_03.wav`, `sanjo_gayageum_sus_mid_03.wav`

### 산조대금 (1개)

국립국악원 국악기 디지털 음원(단음), 공공누리 제1유형, https://www.gugak.go.kr/digitaleum/front/monotone/list.do (2026-12-31 받음)

`sanjo_deageum_scale_vib_39.wav`

### 거문고 (4개)

국립국악원 국악기 디지털 음원(단음), 공공누리 제1유형, https://www.gugak.go.kr/digitaleum/front/monotone/list.do (2026-12-31 받음)

`gumungo_D_scale_loud_81.wav`, `gumungo_D_scale_mid_80.wav`, `gumungo_U_scale_loud_02.wav`, `gumungo_U_scale_mid_02.wav`

### 산조아쟁 (1개)

국립국악원 국악기 디지털 음원(단음), 공공누리 제1유형, https://www.gugak.go.kr/digitaleum/front/monotone/list.do (2026-12-31 받음)

`SanjoAjaeng_2.wav`

### 장구 덩 (3개)

국립국악원 국악기 디지털 음원(단음), 공공누리 제1유형, https://www.gugak.go.kr/digitaleum/front/monotone/list.do (2026-12-31 받음)

`Janggu_1_3.wav`, `Janggu_1_2.wav`, `Janggu_1_1.wav`

### 장구 기덕 (3개)

국립국악원 국악기 디지털 음원(단음), 공공누리 제1유형, https://www.gugak.go.kr/digitaleum/front/monotone/list.do (2026-12-31 받음)

`Janggu_2_3.wav`, `Janggu_2_2.wav`, `Janggu_2_1.wav`

### 장구 쿵 (3개)

국립국악원 국악기 디지털 음원(단음), 공공누리 제1유형, https://www.gugak.go.kr/digitaleum/front/monotone/list.do (2026-12-31 받음)

`Janggu_3_3.wav`, `Janggu_3_2.wav`, `Janggu_3_1.wav`

### 장구 더러러러 (3개)

국립국악원 국악기 디지털 음원(단음), 공공누리 제1유형, https://www.gugak.go.kr/digitaleum/front/monotone/list.do (2026-12-31 받음)

`Janggu_4_3.wav`, `Janggu_4_2.wav`, `Janggu_4_1.wav`

### 장구 덕 (3개)

국립국악원 국악기 디지털 음원(단음), 공공누리 제1유형, https://www.gugak.go.kr/digitaleum/front/monotone/list.do (2026-12-31 받음)

`Janggu_5_3.wav`, `Janggu_5_2.wav`, `Janggu_5_1.wav`

### 북(용고) (3개)

국립국악원 국악기 디지털 음원(단음), 공공누리 제1유형, https://www.gugak.go.kr/digitaleum/front/monotone/list.do (2026-12-31 받음)

`Yonggo_3.wav`, `Yonggo_2.wav`, `Yonggo_1.wav`

### 꽹과리 (4개)

국립국악원 국악기 디지털 음원(단음), 공공누리 제1유형, https://www.gugak.go.kr/digitaleum/front/monotone/list.do (2026-12-31 받음)

`Kkwaenggwari_1_2.wav`, `Kkwaenggwari_1_3.wav`, `Kkwaenggwari_2_2.wav`, `Kkwaenggwari_2_3.wav`

### 징 (1개)

국립국악원 국악기 디지털 음원(단음), 공공누리 제1유형, https://www.gugak.go.kr/digitaleum/front/monotone/list.do (2026-12-31 받음)

`Jing_1.wav`

### 바이올린 합주 (9개)

VSCO 2 Community Edition, Versilian Studios, CC0 1.0, https://github.com/sgossner/VSCO-2-CE

`Strings_Violin_Section_susVib_VlnEns_susVib_B2_v2.wav`, `Strings_Violin_Section_susVib_VlnEns_susVib_D3_v2.wav`, `Strings_Violin_Section_susVib_VlnEns_susVib_Fs3_v2.wav`, `Strings_Violin_Section_susVib_VlnEns_susVib_A3_v2.wav`, `Strings_Violin_Section_susVib_VlnEns_susVib_C4_v2.wav`, `Strings_Violin_Section_susVib_VlnEns_susVib_E4_v2.wav`, `Strings_Violin_Section_susVib_VlnEns_susVib_G4_v2.wav`, `Strings_Violin_Section_susVib_VlnEns_susVib_B4_v2.wav`, `Strings_Violin_Section_susVib_VlnEns_susVib_D5_v2.wav`

### 비올라 합주 (6개)

VSCO 2 Community Edition, Versilian Studios, CC0 1.0, https://github.com/sgossner/VSCO-2-CE

`Strings_Viola_Section_susvib_ViolaEns_susvib_D2_v1_1.wav`, `Strings_Viola_Section_susvib_ViolaEns_susvib_E2_v1_1.wav`, `Strings_Viola_Section_susvib_ViolaEns_susvib_G2_v1_1.wav`, `Strings_Viola_Section_susvib_ViolaEns_susvib_B2_v1_1.wav`, `Strings_Viola_Section_susvib_ViolaEns_susvib_D3_v1_1.wav`, `Strings_Viola_Section_susvib_ViolaEns_susvib_F3_v1_1.wav`

### 첼로 합주 (5개)

VSCO 2 Community Edition, Versilian Studios, CC0 1.0, https://github.com/sgossner/VSCO-2-CE

`Strings_Cello_Section_susvib_susvib_C1_v1_1.wav`, `Strings_Cello_Section_susvib_susvib_E1_v1_1.wav`, `Strings_Cello_Section_susvib_susvib_G1_v1_1.wav`, `Strings_Cello_Section_susvib_susvib_B1_v1_1.wav`, `Strings_Cello_Section_susvib_susvib_D2_v1_1.wav`

### 콘트라베이스 (5개)

VSCO 2 Community Edition, Versilian Studios, CC0 1.0, https://github.com/sgossner/VSCO-2-CE

`Strings_Solo_Contrabass_SusVib_BKCtbss_SusVib_Fs0_v1_rr1.wav`, `Strings_Solo_Contrabass_SusVib_BKCtbss_SusVib_G0_v1_rr1.wav`, `Strings_Solo_Contrabass_SusVib_BKCtbss_SusVib_As0_v1_rr1.wav`, `Strings_Solo_Contrabass_SusVib_BKCtbss_SusVib_C1_v1_rr1.wav`, `Strings_Solo_Contrabass_SusVib_BKCtbss_SusVib_E1_v1_rr1.wav`

### 호른 (4개)

VSCO 2 Community Edition, Versilian Studios, CC0 1.0, https://github.com/sgossner/VSCO-2-CE

`Brass_F_Horn_sus_MOHorn_sus_D2_v2_1.wav`, `Brass_F_Horn_sus_MOHorn_sus_F2_v2_1.wav`, `Brass_F_Horn_sus_MOHorn_sus_A2_v2_1.wav`, `Brass_F_Horn_sus_MOHorn_sus_C3_v2_1.wav`

### 비올라 합주, 짧게 끊는 활 (24개)

VSCO 2 Community Edition, Versilian Studios, CC0 1.0, https://github.com/sgossner/VSCO-2-CE

`Strings_Viola_Section_spic_Violas_spic_E2_v1_rr1.wav`, `Strings_Viola_Section_spic_Violas_spic_E2_v2_rr1.wav`, `Strings_Viola_Section_spic_Violas_spic_E2_v2_rr2.wav`, `Strings_Viola_Section_spic_Violas_spic_G2_v1_rr1.wav`, `Strings_Viola_Section_spic_Violas_spic_G2_v2_rr1.wav`, `Strings_Viola_Section_spic_Violas_spic_G2_v2_rr2.wav`, `Strings_Viola_Section_spic_Violas_spic_B2_v1_rr1.wav`, `Strings_Viola_Section_spic_Violas_spic_B2_v2_rr1.wav`, `Strings_Viola_Section_spic_Violas_spic_B2_v2_rr2.wav`, `Strings_Viola_Section_spic_Violas_spic_D3_v1_rr1.wav`, `Strings_Viola_Section_spic_Violas_spic_D3_v2_rr1.wav`, `Strings_Viola_Section_spic_Violas_spic_D3_v2_rr2.wav`, `Strings_Viola_Section_spic_Violas_spic_F3_v1_rr1.wav`, `Strings_Viola_Section_spic_Violas_spic_F3_v2_rr1.wav`, `Strings_Viola_Section_spic_Violas_spic_F3_v2_rr2.wav`, `Strings_Viola_Section_spic_Violas_spic_A3_v1_rr1.wav`, `Strings_Viola_Section_spic_Violas_spic_A3_v2_rr1.wav`, `Strings_Viola_Section_spic_Violas_spic_A3_v2_rr2.wav`, `Strings_Viola_Section_spic_Violas_spic_C4_v1_rr1.wav`, `Strings_Viola_Section_spic_Violas_spic_C4_v2_rr1.wav`, `Strings_Viola_Section_spic_Violas_spic_C4_v2_rr2.wav`, `Strings_Viola_Section_spic_Violas_spic_E4_v1_rr1.wav`, `Strings_Viola_Section_spic_Violas_spic_E4_v2_rr1.wav`, `Strings_Viola_Section_spic_Violas_spic_E4_v2_rr2.wav`

### 하프 (9개)

VSCO 2 Community Edition, Versilian Studios, CC0 1.0, https://github.com/sgossner/VSCO-2-CE

`Strings_Harp_KSHarp_G3_mf.wav`, `Strings_Harp_KSHarp_B3_mf.wav`, `Strings_Harp_KSHarp_D4_mf.wav`, `Strings_Harp_KSHarp_F4_mf.wav`, `Strings_Harp_KSHarp_A4_mf.wav`, `Strings_Harp_KSHarp_C5_mf.wav`, `Strings_Harp_KSHarp_E5_mf.wav`, `Strings_Harp_KSHarp_G5_mf.wav`, `Strings_Harp_KSHarp_B5_mf.wav`

### 팀파니 (11개)

VSCO 2 Community Edition, Versilian Studios, CC0 1.0, https://github.com/sgossner/VSCO-2-CE

`Percussion_Timpani_Timpani1_Hit_v3_rr1_Sum.wav`, `Percussion_Timpani_Timpani1_Hit_v3_rr2_Sum.wav`, `Percussion_Timpani_Timpani2_Hit_v3_rr1_Sum.wav`, `Percussion_Timpani_Timpani2_Hit_v4_rr1_Sum.wav`, `Percussion_Timpani_Timpani2_Hit_v4_rr2_Sum.wav`, `Percussion_Timpani_Timpani3_Hit_v3_rr1_Sum.wav`, `Percussion_Timpani_Timpani3_Hit_v4_rr1_Sum.wav`, `Percussion_Timpani_Timpani3_Hit_v4_rr2_Sum.wav`, `Percussion_Timpani_Timpani4_Hit_v3_rr1_Sum.wav`, `Percussion_Timpani_Timpani4_Hit_v4_rr1_Sum.wav`, `Percussion_Timpani_Timpani4_Hit_v4_rr2_Sum.wav`

음은 12칸이다. `Timpani1_Hit_v3_rr1`은 여린 소리와 센 소리에 같이 쓴다.

### 작은북 (4개)

VSCO 2 Community Edition, Versilian Studios, CC0 1.0, https://github.com/sgossner/VSCO-2-CE

`VSCO_1_Percussion_drums_snare_drum1_snare1_pp_1.wav`, `VSCO_1_Percussion_drums_snare_drum1_snare1_p_1.wav`, `VSCO_1_Percussion_drums_snare_drum1_snare1_mp_1.wav`, `VSCO_1_Percussion_drums_snare_drum1_snare1_mp_2.wav`

### 심벌 (2개)

VSCO 2 Community Edition, Versilian Studios, CC0 1.0, https://github.com/sgossner/VSCO-2-CE

`VSCO_1_Percussion_varMetal_Cymbals_clash_crash_hit_mp_loose.wav`, `VSCO_1_Percussion_varMetal_Cymbals_clash_crash_hit_ff_loose.wav`

### 트라이앵글 (2개)

VSCO 2 Community Edition, Versilian Studios, CC0 1.0, https://github.com/sgossner/VSCO-2-CE

`VSCO_1_Percussion_varMetal_triangle_1_triangle1_hit_mp.wav`, `VSCO_1_Percussion_varMetal_triangle_1_triangle1_hit_pp.wav`

### 심벌 굴리기 (1개)

VSCO 2 Community Edition, Versilian Studios, CC0 1.0, https://github.com/sgossner/VSCO-2-CE

`VSCO_1_Percussion_varMetal_Cymbals_susp_susp_hit_softmall_roll2_cresc.wav`

### 방 울림

Swirly Drums, Karoryfer, CC0 1.0, https://github.com/sfzinstruments/karoryfer.swirly-drums 의 방 마이크 녹음에서 만들었다.
