# Noname Soccer · Arcade Futbol

[Proje ve kurulum](../README.md) · [F8 ile pozisyon kaydı](docs/pozisyonlar.md) · [Lisans ve içerikler](../ASSETS.md)

Tarayıcıda oynanan 3 boyutlu arcade futbol. Tek başına bilgisayara karşı, aynı bilgisayarda iki kişi karşılıklı veya aynı takımda, ya da çevrimiçi bir arkadaşınla karşılıklı oynanır. Sekiz kulübün saha oyuncuları birebir eşittir, iki tarafın kalecileri de birbirine eşittir. Forma seçimi kimseye üstünlük sağlamaz. Takımlar, formalar, oyuncular, stadyum ve müzik tamamen kurgusaldır. Panolardaki reklamlar Volosoft'un kendi ürünleridir.

[Hızlı başlangıç](#hızlı-başlangıç) · [Tuşlar](#tuşlar) · [Tuşları değiştir](#tuşları-değiştir-f2) · [Antrenman](#antrenman-t) · [Nasıl oynanır](#nasıl-oynanır) · [Aynı bilgisayarda iki kişi](#aynı-bilgisayarda-iki-kişi) · [Çevrimiçi](#çevrimiçi-f) · [Maç analizi](#maç-analizi-ve-xg) · [F8 kayıtları](#pozisyonu-notla-sakla-ve-paylaş-f8) · [Test komutları](#test-komutları)

## Hızlı başlangıç

```
npm install
npm run dev
```

1. Tarayıcıda `http://localhost:5180` adresini aç.
2. **MAÇA BAŞLA** seçiliyken ← ve → ile kupa, hızlı maç ya da iki kişiyi seç. Aynı cihazda iki kişi için en az bir oyun kolu gerekir.
3. Tek Enter ile başla. Oyun kolunda A ya da START aynı işi görür.
4. Oklarla koş, S ile pas ver, D ile şut çek, E'yi basılı tutup depar at.
5. Savunmada D'ye kısa basıp topa gir, basılı tutup pres yap. Q ile oyuncu değiştir.
6. Hızlı maçın ya da aynı cihazda iki kişilik maçın sonuç panelinde **RÖVANŞ** seçili gelir, tek Enter ya da A ile aynı iki takım yeniden başlar. Kupada aynı tuş sıradaki turu, kaybettiysen kalan hakkınla aynı turu açar.

İlk maçta zorluğu **Maç ayarları** sayfasından Kolay yapabilirsin. Esc oyunu duraklatır. Önce tuşlara alışmak istersen açılış ekranında T'ye bas, süresiz ve skorsuz [antrenman](#antrenman-t) açılır.

Oyun WebGL 2 ister. Açılmazsa tarayıcıda donanım hızlandırmayı aç ve sayfayı yenile. 5180 numaralı kapı doluysa sunucu başlamaz, önce o kapıyı kullanan programı kapat.

## Tuşlar

Bunlar hazır gelen tuşlardır. Hepsini [F2 ekranında](#tuşları-değiştir-f2) değiştirebilirsin, yalnız oklar, çubuk ve yön tuşları sabittir.

| Hücumda | Klavye | Oyun kolu |
|---|---|---|
| koş, nişan al | Oklar | sol çubuk, yön tuşları |
| depar | E, Shift, Boşluk (basılı tut) | RB, LT, RT (basılı tut) |
| pas | S | A |
| ara pası | W | A (uzun basış) |
| şut | D | X, B |
| orta, havadan pas, aşırtma | A | Y |
| çalım | Q | LB |
| sahte şut | D basılıyken Q | X ya da B basılıyken LB |
| pası arkadakine bırak | R, pas gelirken | R3 (sağ çubuğa bas), pas gelirken |
| topu sakla | okları bırak | çubuğu bırak |

| Savunmada | Klavye | Oyun kolu |
|---|---|---|
| koş | Oklar | sol çubuk, yön tuşları |
| depar | E, Shift, Boşluk (basılı tut) | RB, LT, RT (basılı tut) |
| omuz at, ayak uzat | D (kısa basış) | A (kısa basış) |
| pres | D (basılı tut) | A (basılı tut) |
| kayarak müdahale | A | X, B |
| oyuncu değiştir | Q | LB |

Maç içindeki ve menülerdeki öteki tuşlar aşağıdadır, bunlar değişmez.

| Klavye | Oyun kolu | İş |
|---|---|---|
| Esc, P | START | duraklat |
| Enter, fare tıklaması | A | gol tekrarını, maçın hareketini, özeti ve töreni geç |
| L | SELECT | maçta kamera: Yakın, Orta, Geniş, Panorama |
| M / N | | ses / menü müziği |
| F2 | SELECT | Tuşlar ekranı, yalnız açılış ekranında |
| F3 | | Ayarlar, açılışta ve maçta |
| F7 | | gol videosunu aç ya da kapat, maçta ve Ayarlar'da |
| F8 | duraklatınca **POZİSYON İŞARETLE** | maçta pozisyonu işaretle |
| Tab, Y | Y | maç analizi, devre arasında ve maç sonunda |

### Tuşları değiştir (F2)

Açılış ekranında F2'ye, kolda SELECT'e ya da **TUŞLAR** düğmesine bas. **KLAVYE** ve **KUMANDA** sekmesinde satırı seç, yeni tuşa bas. Esc, kolda START vazgeçer. Dolu bir tuşu seçersen iki işin tuşları yer değiştirir. Seçimin tarayıcıda saklanır, sıfırlama düğmesi varsayılana döndürür.

**DÜZEN** sekmesi klavyeyi, P1 ve P2 kumandasını ayrı ayrı ayarlar. Sekmeler kolda LB ve RB ile, klavyede sekme seçiliyken ← ve → ile döner.

| Satır | Ne yapar |
|---|---|
| Kimin tuşları | Klavye, Kumanda P1 ya da Kumanda P2. Tek başınayken kolun P1'dir. İki kolda ilk kol P1, ikincisi P2 olur. P1 klavyedeyse tek kol P2'dir. |
| Düzen | Modern yukarıdaki tablodur. Klasik yalnız kol içindir. Bir tuşu değiştirince Özel olur. P2 kendi düzenini yapana dek P1'inkini kullanır. |
| Hücum ve savunma | **Ayrı ayrı** seçersen bir tuş topla başka, topsuz başka iş yapabilir. Öteki sekmede iki sütun yan yana çıkar, çalım ve oyuncu değiştirme de ayrı tuşlara konabilir. |
| Uzun pas | Kolda pas tuşunu uzun basınca ara pası mı, sert pas mı çıksın. Sert pas için önce ara pasına ayrı bir tuş ver. |
| Ölü bölge, tam hız | Çubuğun ne kadar itilince algılanacağı ve tam hıza çıkacağı. |
| TUŞLARI DENE | Bastığın tuşu ve işini resimde yakar, START ya da Esc bitirir. |

#### Klasik oyun kolu düzeni

| A | B | X | Y | LB | RB | LT, RT | R3 |
|---|---|---|---|---|---|---|---|
| pas, uzun basınca sert pas | şut, savunmada omuz ve pres | orta, savunmada kayma | ara pası | oyuncu değiştir | çalım | depar | arkaya bırak |

Oklar, Esc, P, L, M, N, Enter, Tab, Ctrl, Alt ve F1-F12 ile kolda START, SELECT ve yön tuşları başka işe verilemez. F harfi verilebilir. Bu kılavuz hazır gelen tuşları yazar, düzenini değiştirdiysen kendi tuşunu düşün.

### Açılış ekranı

Fareyle de gezebilirsin. Dişli düğmesi Ayarlar'ı, sağ üstteki TR / EN düğmesi menü dilini açar.

| Klavye | Oyun kolu | İş |
|---|---|---|
| ↑ ↓ | çubuk, yön tuşları | satırlar arasında gez |
| ← → | çubuk, yön tuşları | maç türünü, kulübü ya da ayarı değiştir |
| Enter / Esc | A / B | seç / geri |
| O | Y | tek kişi, karşılıklı, aynı takım |
| T | **ANTRENMAN** düğmesi | antrenman ve F8 kayıtları |
| F | **ÇEVRİMİÇİ** düğmesi | arkadaşınla çevrimiçi oyna |
| 1-7 | LB, RB | rakip |
| | LT, RT | kendi kulübün |
| C | X | iki kişide cihaz düzeni |
| F2 / F3 | SELECT / dişli düğmesi | tuşlar / ayarlar |

## Antrenman (T)

Süre ve skor yoktur, tek kişiliktir. Menüde seçtiğin kulüpler, hava ve zorluk geçerlidir. Kupan, rekorun ve maç seçimlerin değişmez.

| Egzersiz | Hedefler |
|---|---|
| **Serbest oyun**, bütün takımın kaleciye karşı | 5 pas, 2 ver-kaç, 2 ara pası, 3 gol |
| **Frikik** | 2 falsolu isabet, 2 sert isabet, 2 doğrudan gol |
| **Korner** | 2 ön direk, 2 arka direk, 2 kısa korner, kornerden 1 gol |
| **Penaltı** | yeşilde 3 vuruş, sol köşeye 2 gol, sağ köşeye 2 gol |
| **Savunma** | 2 pres, 2 müdahale, 2 kayarak müdahale, 3 top kazanma |
| **Bire bir** | 2 vücut çalımı, 2 yana çalım, 1 sahte şut, 2 kez çalım ve gol |

Hedefler sol üstte durur, sıradaki hedefin nasıl yapılacağı senin tuşlarınla yazar. İlerlemen tarayıcıda saklanır, egzersiz listesindeki **İlerlemeyi sıfırla** onu siler. Deneme bitince yenisi kendiliğinden başlar. İyi bir denemeden ya da üç kaçırmadan sonra yer değişir.

| Klavye | Oyun kolu | İş |
|---|---|---|
| Enter | SELECT | aynı yerden yeniden |
| Tab | duraklatınca **BAŞKA KONUM** | başka yerden dene, penaltıda yoktur |
| Esc, P | START | duraklat |

**Çıkış.** Duraklatıp **ANA MENÜ**'yü seç. Aynı yerdeki **EGZERSİZLER** başka bir çalışmaya geçirir. F7 ve F8 egzersizde çalışmaz. **KAYITLAR** düğmesi F8 ile sakladığın pozisyonları açar, onları [sahada yeniden oynayabilirsin](#pozisyonu-yeniden-oyna).

## Nasıl oynanır

- **Pasın yönü ve gücü.** Yön tuşu pasın hattını, basma süresi gücünü belirler. Kısa dokunuş yakındaki uygun arkadaşına, uzun basış daha uzağa ve koşan oyuncunun daha önüne gider. Beyaz halka hedefi gösterir, kırmızı halka ofsayt demektir. Halka istediğin arkadaşındayken tuşu bırak. Tuş basılıyken yönü çevirirsen hedef değişir, yönü tuştan bir an önce bırakman ise değiştirmez. Koşarken de verebilirsin, ama arkandaki uzak bir arkadaşına vermek için oyuncu önce döner. Hemen arkandakine kısa basış topuk pasıdır.
- **Ver-kaç ve ara pası.** Önü boşsa ve geride yeterince adam kalıyorsa pası veren kendiliğinden ileri koşar. Yönü ona ya da koştuğu boşluğa çevir, S'ye hemen bir daha kısa bas. W topu koşu yoluna, savunmanın arkasındaki boşluğa bırakır. Forvet bazen önce sana yaklaşır, sonra savunmacının arkasına kaçar, W'ye o an bas. Top gelmeden basılan tuş gelişine oynanır.
- **Pası arkadakine bırakma (R, kolda R3).** Yerden gelen pasın yolunda, oyuncunun arkasında bir arkadaşın daha varsa kullan. Oyuncu kenara çekilir, top hızını kesmeden arkadakine gider ve oyun ona geçer. Pasa vurulmadan hemen önce ya da top yoldayken bas, top ayağına varmak üzereyken geç kalırsın. Örnek: S ile öndeki forvete oyna, top yoldayken R'ye bas, topu onun arkasındaki arkadaşınla al. Arkada uygun biri yoksa, top havadaysa ya da pas, şut gibi başka bir tuşa da bastıysan R etkisizdir, oyuncu topu her zamanki gibi oynar. Araya giren rakip bıraktığın topu kapabilir.
- **Destek koşuları.** Ortada topu tutarken biri yakına gelir, bir başkası ileride boşa çıkmaya çalışır. Önün kapalıysa yönü geriden gelen arkadaşına çevirip S'ye bas, oyunu oradan yeniden kur.
- **Kanat.** Önünü bir rakip kestiğinde arkandan gelen arkadaşın boş koridora bindirebilir, topu W ile koşusuna bırak. Sen kanattan ilerledikçe biri arka direğe, kaleye yaklaşınca biri de yakın direğe koşar. A'ya basarken ↑ ya da ↓ ile hangi direğe ortalayacağını seç, kısa basış topu alçak gönderir. Çizgiye yaklaşınca geriye bak, ceza sahasının önüne gelen arkadaşına S ile çıkarabilirsin. Bilgisayar da bindirir, zorluk arttıkça daha sık.
- **Kanat değiştirme.** Bir kanatta sıkışınca S ile gerideki boş arkadaşına dön, oradan öbür tarafa aç. Vaktin varsa yönü karşı kanada çevirip A'yı uzun tut, top oraya tek pasta gider. Orta ve Zor'da bilgisayar da sıkıştığı kanattan böyle çıkar, gerideki boş adamını gözden kaçırma. Sen hep aynı kanattan gelirsen oradaki pas yolunu kapatmaya başlar, öbür kanattan gelmek bunu bozar.
- **Yüksek pas (A).** Kanatta, kaleye yakınken orta açar. Kaleci öne çıkmışsa aşırtma dener. Diğer yerlerde uzun, havadan pas atar.
- **Taç.** Oyuncu topu kendisi alıp çizgiye gelir, bunun için tuşa basman gerekmez. Yön ver ve S'ye bas, uzun basış daha uzaktaki arkadaşına gider. Çok beklersen atış rakibe geçer.
- **İlk kontrol.** Top gelirken bir yön tutarsan oyuncu topu o boşluğa açar, E ile daha uzağa açar. Yön vermezsen topu ayağının dibinde tutar. Yakındaki rakip, sert top ve keskin dönüş kontrolü zorlaştırır.
- **Top sürüş ve E.** E basılıyken oyuncu topa daha seyrek ve daha uzun dokunur, önü boşsa topu açıp peşinden koşar. Top ayağından açılmışken dönmek ya da durmak istersen önce ona yetişmesi gerekir, yakındaki rakip araya girebilir. E'yi boş alanda kullan. Bırakınca da önce topa yetişir, sonra onu ayağının yakınına toplar. Bu yüzden rakibe varmadan, dönmeden ve vurmadan biraz önce bırak.
- **Durup koruma.** Yön tuşlarını bırakınca oyuncu durur ve topu tabanının altına alır. Yakında rakip varsa gövdesini araya koyar, rakip daha seyrek ayak uzatır. Destek gelene kadar kısa süre kullan, çok beklersen üstüne gelirler. Yanında rakip varken yaklaşık iki saniye yön vermezsen oyuncu onu izlemeyi bırakır, top açıkta kalır. Koşarken yanındaki rakip omuz atacaksa, omzu değmeden hemen önce yönü ona çevir, darbenin çoğunu böyle karşılarsın.
- **Şut.** Kısa basış falsolu plase, uzun basış sert şuttur. Barı yeşil bölgede bırakmak **tam isabet** getirir. Bar sonuna kadar dolarsa top yükselir. Sırtın kaleye dönükken oyuncu önce döner ve vuruş gecikir.
- **Vuruşta denge.** En temiz şut, kaleye dönük ve dengeli koşarken çıkar. Yana kayarken, kaleden uzaklaşırken ya da omuz yerken vurursan top yavaşlar, sapar ve üstten gidebilir. Dengesiz şuttan sonra toparlanman da uzar. Pasta gövdenin yönü önemlidir, iyice yanına ya da arkana verdiğin pas yavaşlar. Sert gelen topu gelişine oynamak da isabeti düşürür. Vaktin varsa önce topu al, vereceğin yöne dön.
- **Karşı karşıya.** Aranızda savunmacı kalmayınca kaleci öne çıkıp açıyı kapatır ve koştuğun yönü okur. Dümdüz vurmak kötü seçimdir. Vuruştan hemen önce yönü öbür köşeye çevirirsen onu ters ayakta yakalayabilirsin. Çok açıldıysa A ile aşırt, yanında boş bir arkadaşın varsa S ile ona ver.
- **Hava topu.** Top yüksekteyken şuta basarsan kafa, inerken basarsan vole vurursun. Kale önünde topun çevresinde bir halka daralır, yeşile dönünce bas. Geç kalan kafa zayıf ve dağınık çıkar. Kafada köşeyi yön tuşuyla, top alnına değene kadar seçebilirsin. Şut tuşuna dokunup bırakırsan top yere, basılı tutarsan yukarı gider. S topu kafayla bir arkadaşına indirir. Kaleye yakın ve sırtın dönükse röveşata dener.
- **Alçak ortaya balıklama kafa.** Kanattan A'ya, kolda Y'ye kısa dokun, ortadaki oyuncunla kaleye doğru koşmayı sürdür. Top gelmeden en geç yarım saniye önce D'ye, kolda X ya da B'ye bas. Top bir adım önünden geçiyorsa oyuncu kendini atıp kafa vurur. Top ayağına geliyorsa, yerinde duruyorsan ya da geç bastıysan aynı tuşla normal vole vurmayı dener. Önü kalabalıksa atlamaz. Atlayan oyuncu bir buçuk saniye kadar yerde kalır, dönen topa başkasıyla koş.
- **FIRTINA barı.** Pasla ya da koşarak topun gerisinde bıraktığın her rakip barı doldurur, bir atakta her rakip bir kez sayılır. Çalım, top kapma, pas kesme, şut engelleme, hemen şuta dönen pas ve kurtarış da doldurur. Tek dokunuşla, ver-kaçla ya da iyi bir hareketten sonraki üç saniye içinde verdiğin pas iki kat sayılır. En çabuk yolu topu kapıp hemen W ile savunmanın arkasına oynamak ve şutu bekletmemektir. Geride top çevirmek barı doldurmaz. Gol yiyen takımın barı yükselir, son iki dakikada ve uzatma devrelerinde bar daha çabuk dolar.
- **Fırtına şutu.** **FIRTINA HAZIR!** yazınca D'yi, kolda X ya da B'yi şut barının yarısını geçene kadar tut. Yeşilde bırakman gerekmez. Güçlü vole ve röveşata da fırtına olur, kafa, aşırtma ve kısa plase barı harcamaz. Kaleyi karşıdan gördüğün yerden vur, dar açıda isabeti düşer. Sahte şutla vazgeçersen bar dolu kalır. Seri penaltılarda ve antrenmanda yoktur.
- **Fırtına esintisi.** Bar doluyken iyi oynadığın bir an da Fırtına gibi eser. En az iki rakibi geçip koşan arkadaşının önüne düşen ara pası biraz daha diri çıkar. Kanattan A'yı, kolda Y'yi barın yarısına kadar tutup dengeli vurduğun orta daha çok kıvrılır. Yan yana koşarken temiz bir omuzla topu alman ya da rakibin ileri pasını koşup kesmen de görülür ve duyulur, ama sana güç katmaz. Ayrı tuşu yoktur, her dolumda bir kez olur ve barı harcamaz, barı yalnız Fırtına şutu boşaltır. Baskı altında, ters vücutla, havadan ve duran toptan gelmez.
- **Çalım (Q, kolda LB).** Hangi numaranın çıkacağını yön tuşun ve önündeki rakip belirler. Koştuğun yöne göre yana ya da çapraza basarsan topun üstünden adımlayıp o yana keser, geriye basarsan topu tabanıyla geri çeker. Önün boşsa rulet yapar. Düz koşarken önünde rakip varsa omuz düşürüp açık yanından geçer. Rakip üstüne geliyorsa topu bir yanından atıp öbür yanından dolaşabilir. Rakip tam karşında bacakları açık yakalanırsa top kendiliğinden bacak arasından gider, bunun ayrı tuşu yoktur. Gökkuşağı yalnız iki yan da kapalıyken, duran bir rakibe hızla koşarken çıkar.
- **Çalımın anı.** En iyi an, rakibin sana koştuğu ya da ayağını uzattığı andır. Gözü topta geri çekilen rakip kolay kanmaz ve topu kapabilir. Üst üste denersen rakip takım alışır, tutmayan çalım daha çok alıştırır, numarayı değiştirmek de bunu silmez. Alışan takım Orta ve Zor'da çalımın biter bitmez ayak uzatmaya çalışır. Bir süre ara verince yine etkili olur.
- **Sahte şut.** D'yi basılı tut ve bırakmadan Q'ya bas, kolda X ya da B basılıyken LB'ye bas. Şut çıkmaz, oyuncu topu o an tuttuğun yöne alır. Kaleye yakınken şutun önüne atlayan savunmacı geçilmiş olur, yerinde bekleyen kanmaz. D'yi yeni bıraktıysan ayak topa değene kadar Q yine şuttan vazgeçirir.
- **Omuz ve pres (D, kolda A).** Rakiple yan yana koşarken kısa basış omuz atar, topa yakınken ayak uzatır. Arkadan omuz işe yaramaz. Gerideysen D'yi basılı tut, oyuncu önce rakibin yanına yetişir, sonra ona yaslanır. Yanındayken yön tuşuyla da yaslanabilirsin. Hemen ardından atılan ikinci omuz daha az sarsar. Boşa giden hamle dengeni bozar, rakipten ayrılıp serbest koşunca daha çabuk toparlanırsın. Geç kalan müdahale faul ve kart getirir.
- **Yerinde duranın topunu alma.** Arkasından kısa basıp dalma, faul olabilir. D'yi, kolda A'yı basılı tut. Oyuncun çevresinden dolaşır, top açıkta kalınca ayağını sokar.
- **Savunmada oyuncu seçimi (Q, kolda LB).** Sahadaki küçük işaret, Q'ya basınca geçeceğin oyuncuyu gösterir. Başka birini istiyorsan hemen bir daha bas. Otomatik değişim, yön tuşuyla bilerek koşturduğun oyuncuyu sende bırakır, örneğin bir pas yolunu kapatırken ya da rakibi kovalarken. Kalen tehlikedeyse ve başka biri zamanında yetişecekse ya da oyuncun pozisyonun dışında kaldıysa yine değiştirir.
- **Kademe.** Sen topa basarken bir arkadaşın birkaç metre arkanda, kale tarafında bekler ve geçilirsen o girer. Bu yüzden her topa dalma, önce rakibi yavaşlat. Orta ve Zor'da iki kişi birden aynı adama koşarsa rakip bazen boşalan yere hemen oynar, biriniz pas yolunda kalsın. Örnek: kanatta D'yi basılı tutup rakibin yanında kal. Seni geçerse ve işaret kademedeki arkadaşının altındaysa, Q ile ona geçip rakibi kendin karşıla.
- **Seken ve sahipsiz top.** Orta alanda rakiple topa yan yana koşarken D'ye, kolda A'ya kısa basarsan omuzla yer açarsın. Kalelere yakınken D, kolda X ya da B, top gelmeden basılan şut ya da uzaklaştırmadır. Şuttan sonra durma, kaleciden ya da savunmacıdan dönen topa koş ve ona varmadan hemen önce bas. Çok erken basılan tuş boşa gider. Kendi kalene giden topu çizgiden çıkarmak için A ya da D'ye, kolda X ya da B'ye bas.
- **Kaleci.** Top elindeyken yön ve S ile elle dağıtır, güvenli yol yoksa degaj yapar. D yön verdiğin tarafa degajdır. Topu 8 saniyeden uzun tutamaz.
- **Korner.** Yönü ekranda gördüğün ön ya da arka direğe çevirip A'ya bas, top oraya koşan arkadaşına ortalanır. Yönü kaleden uzağa verirsen penaltı noktasındaki arkadaşını arar. Yön vermezsen kısa dokunuş ön direğe, dolu bar arka direğe gider. Kısa korner için yön vermeden S'ye dokun, top yakına gelen arkadaşına gider, oradan ortalayabilir ya da geri çevirebilirsin. Koşular vuruşla birlikte başlar, topun kime gideceğini halka gösterir. Bir arkadaşın da ceza yayında uzaklaştırılan topu bekler.
- **Son kornerde kaleci.** İkinci yarının ya da ikinci uzatma devresinin sonunda, saatin yanında +DK yazarken ve bitime en çok 10 saniye kala, tek farkla gerideki takımın kornerine kendi kalecisi de çıkar. Tuşu yoktur, ekranda **KALECİ DE GELDİ!** yazar. Topu ona göndermek için yönü kaleden uzağa çevirip A'ya, kolda Y'ye bas. Top yoldayken kaleciyi sen oynarsın, halka yeşile dönünce D ile, kolda X ya da B ile kafayı vur. Orada elini kullanamaz ve golü garanti etmez. Rakip topu alınca ya da top uzaklaşınca kalesine koşar, varana kadar kale boştur. Rakibin kalecisi çıktıysa topu kazan, orta çizgiyi biraz geçince boş kaleye şut çek. Her zorlukta ve iki kişilik maçlarda da böyledir.
- **Frikik.** Kaleye yakınken kamera topun arkasına geçer, ← ve → köşeyi seçer. Baraj yakın direği kapatır. D'ye kısa basarsan top yavaşça barajın üstünden kıvrılır, yeşilin başında bırakırsan daha hızlı ve alçak gider. Yeşilin sonunda vuruş sert ve düz çıkar, onu barajın yanındaki açık köşeye gönder. S boşa çıkan arkadaşına kısa pas, A ortadır. Endirektte D topu arkadaşına çevirir, şut ondan gelir.
- **Penaltı.** ← ve → ile nişan al, D'yi basılı tut ve yeşilde bırak, koşu o an başlar. Son adıma kadar yön değiştirebilirsin. Köşeyi erken belli edersen kaleci okuyabilir, en son anda dönersen top köşeye tam gitmeyebilir. Kaledeyken ← ya da → tuşuna vuruş anında bas. Erken atlarsan vuran görür, geç kalırsan yetişemezsin. Ortada kalmak için yön verme.
- **SON TOP.** İkinci yarıda ya da ikinci uzatma devresinde skor eşitken veya fark birken eklenen süre de dolarsa, kaleye yaklaşmış ya da savunmanın arkasına kaçmış atak kesilmez. Skorun altında **SON TOP** ve atağı yapan takım yazar. Top sendeyse kaleye git, topu en çok 7 saniye taşıyabilirsin, bütün atak da en çok 10 saniye sürer. Oyalanırsan, geri dönersen, topu kaptırırsan ya da top dışarı çıkarsa düdük çalar. Şutun dönerse bir kez daha vurabilirsin. Süre dolduktan sonra taç, korner ve kale vuruşu kullanılmaz. Penaltı ile kaleye 40 metreden yakın tek bir frikik kullanılır.
- **Süre biterken gol.** Eklenen süre dolduktan sonra ya da dolmasına yarım saniyeden az kala atılan gol sayılır, sevinç ve tekrar gösterilir ama santra yapılmaz. Hakem düdüğü çalar, devre ya da maç biter. Maçın sonunda skor eşitse eşitlik kuralı işler.
- **Tekrarı geçme.** Golden sonra Enter, kolda A ya da fare tıklaması seni doğrudan santraya götürür. Yakın planlar ve kart sahneleri de çoğu tuşla geçilir, oklar ve depar geçirmez. Tekrarı hiç istemiyorsan F3'te **Sunum** sayfasından kapat.
- **Puan.** Tek kişilik maçta gol, çalım, tam isabet, pas serisi, top kapma, kurtarış ve galibiyet puan verir. Zorluk puanı çarpar. Maç sonunda notun (S, A, B, C, D) ve rekorun görünür.

### Rakibe ve skora göre oyna

Sekiz kulüp eşittir. Aralarında yalnız ad, arma, renk, tribün, kendi sahasındaki çimin biçimi ve oyuncuların görünüşü değişir. Hiçbir kulübün ya da oyuncunun kendine özgü bir gücü, zayıflığı ya da oyun tarzı yoktur, hangisini seversen onunla oyna.

Bilgisayar da kulübe göre oynamaz. Maç boyunca beş oyun biçiminden sırayla geçer, her biri maç saatiyle 9 dakika sürer ve o sırada iki takım için de aynıdır. Skor ve kalan süre de kararlarını etkiler. Kolay'da bu farklar yumuşar.

Orta ve Zor'da topu alan rakip açık bir fırsat görünce o dakikaların hücumunu seçer. Bunu kupada, tek kişilik hızlı maçta ve aynı takımda oynarken görürsün. Şuttan ya da ara pasından önce kısa bir an o yöne döner. O anda önünü kapatır, üstüne gider ya da koşan adamla kalırsan vazgeçer.

| Rakip ne yapıyor | Ne deneyebilirsin |
|---|---|
| Teke tek kalan adamını arıyor, çalım deniyor | Hemen dalma. D'yi basılı tutup yanında kal, top ayağından açılınca bırakıp kısa bas. |
| Kazandığı topla hızla ileri çıkıyor, savunman yerleşmeden arkasına ara pası arıyor | Ortada riskli pas verme. Topu kaptırınca önce kalenle rakibin arasına gir. |
| Topu kaybedince ve sen çizgiye sıkışınca birlikte basıyor, topu senin yarı alanında kaparsa erken şut ya da ver-kaç arıyor | İlk pası çabuk ver, sonra W ile arkalarındaki boşluğu ara. |
| Önünde kimse yokken uzaktan şut çekiyor | Ceza sahasının önünde topu alana erken çık. |
| Geriye düştü, son bölümde öne çıkıyor ve daha çok risk alıyor | Topu kazanınca W ile arkadaki boşluğa oyna. |
| Öne geçti, son bölümde geride bekliyor ve kontra kolluyor | Kanatlara aç, topu ortada kaptırma. |

Kolda hücumda W yerine A'ya uzun bas. Savunmada D'nin yerini de A tutar, basılı tutunca pres yapar, kısa basınca ayak uzatır.

## Aynı bilgisayarda iki kişi

**Karşılıklı** maçta iki takım eşittir, zorluk etkilemez. **Aynı takımda** ikiniz bilgisayara karşı oynarsınız. P1 altın renkli halkayla, P2 mavi baklavayla gösterilir.

- **Tek oyun kolu.** P1 klavyeyle, P2 oyun koluyla oynar.
- **İki oyun kolu.** Otomatik düzende ikiniz de oyun koluyla oynarsınız. Düzeni C, kolda X ile değiştirebilirsin.
- **Bağlantı.** Tarayıcı oyun kolunu ancak bir tuşuna basınca görür. Eksik cihaz varsa ekran kimin beklendiğini yazar. Tarayıcının standart düzende tanımadığı kollar kullanılamaz.
- **Kopma.** Maç durur. Aynı kolu yeniden bağla ya da boştaki başka bir kolun tuşuna bas, sonra **DEVAM** seç. İki kolla oynarken kolu kopan kişi klavyeyle devam edebilir. Klavye öteki oyuncudaysa kolun geri gelmesi gerekir.
- **Aynı takımda paslaşma.** Yönü arkadaşına çevirip S'ye, kolda A'ya kısa bas. Ofsaytta değilse ve aynı hatta daha yakın biri yoksa top ona gider, dibinde olsa bile. Uzun basış daha ilerideki birini arar. Arkadaşına giden topu o kontrol eder, sen koşuna devam edersin. Top ondayken Q yön verdiğin taraftaki başka bir oyuncuya geçirir. Pası arkadakine bırakmak için R'ye ya da R3'e pası veren değil, bekleyen basar. Duran topları ve seri penaltıları sırayla kullanırsınız.

Kollarınızın tuşları ayrı olabilir. İki kişi seçiliyken SELECT'e kim basarsa [Tuşlar ekranı](#tuşları-değiştir-f2) onun kumandasıyla açılır.

Tek başına oynarken klavye ve oyun kolunu aynı anda kullanabilirsin. Tek kişilik maçta kol koparsa klavyeyle devam edilir.

## Maç seçenekleri

**Kupada** ŞİMŞEK ile dört tur oynarsın ve üç devam hakkın vardır. Rakipler SIMBA CITY, TORMENTA (yağmur), RONIN (kar) ve FALKEN sırasıyla gelir ve giderek zorlaşır. Berabere biten maç uzatmaya, sonra seri penaltılara gider. İlerlemen tarayıcıda saklanır.

**Hızlı maçta** iki kulübü de sen seçersin. Seçimlerin sonraki açılışta hazır gelir. Sekiz kulüp de bu oyun için uydurulmuştur ve eşit güçtedir.

| Kulüp | Şehir | İlk forma | İkinci forma |
|---|---|---|---|
| ŞİMŞEK | İstanbul | kırmızı | beyaz |
| TORMENTA | Rio | turkuaz | mercan |
| RONIN | Tokyo | lacivert | pembe |
| FALKEN | Berlin | beyaz | siyah |
| SIMBA CITY | Nairobi | yeşil, siyah | turuncu, siyah |
| MOLEN | Amsterdam | turuncu | koyu mavi |
| MILLBEE | Manchester | sarı | siyah |
| ARNO | Floransa | mor | krem |

ŞİMŞEK, FALKEN, MOLEN ve ARNO ev sahibiyken çim kareli, öteki kulüplerde şeritli biçilir.

| Ayar | Seçenekler | Varsayılan |
|---|---|---|
| Zorluk | Kolay, Orta, Zor | Orta |
| Devre | Kısa 1:00, Normal 1:50, Uzun 3:00 | Normal |
| Gün | Gündüz, Akşam, Gece | Gece |
| Hava | Rastgele, Açık, Yağmur, Kar | Rastgele |
| Eşitlik | Berabere biter, uzatma ve penaltılar, doğrudan penaltılar | Penaltılar |

- Gün ve hava arkadaki sahada hemen görünür. Karda çizgiler kırmızı, top turuncudur.
- **Diziliş** sayfasında iki takım için 4-4-2, 4-3-3 ya da 3-5-2 seçilir. Kupada yalnız kendi dizilişini değiştirirsin.
- Formalar kendiliğinden seçilir. Renkler birbirine ya da kara karışırsa takım ikinci formasını giyer. Kaleciler ve hakemler de iki takımın formasından ayrı bir renk giyer.

## Çevrimiçi (F)

İki arkadaş, her biri kendi cihazında karşılıklı oynar.

1. **Odayı kuran.** Açılış ekranında F'ye bas, kolda **ÇEVRİMİÇİ** düğmesini seç. Aynı evdeyseniz **AYNI AĞ**, değilseniz **İNTERNET** seçili olsun. **ODA KUR** de, sonra **DAVETİ KOPYALA** ya da **KODU KOPYALA** ile arkadaşına gönder.
2. **Katılan.** Davet bağlantısını aç, kod dolu gelir, Enter'a ya da A'ya bas. Yalnız kod geldiyse F'ye bas, kodu yaz ve **KATIL** de. Oda internet için kurulduysa oyun bir kez onayını sorar.
3. İkiniz de **HAZIRIM** deyince maç başlar.

Oda 10 dakika açık kalır, kodu bir kez kullanılır. Kulüpler, dizilişler, süre, gün, hava ve eşitlik kuralı odayı kuranın hızlı maç seçimlerinden gelir.

**Tuşların.** Odayı kuran ya da elle bağlantıda kodu oluşturan ev sahibi ve P1, öteki P2 olur. P2 yalnız maçtaki etikettir, tuşlarını değiştirmez. P2 olsan da kendi cihazındaki klavye düzenin ve **P1** kumanda düzenin geçerlidir. DÜZEN sekmesindeki P2 kumandası yalnız aynı bilgisayardaki ikinci kişi içindir.

| Nereden | Ne gerekir |
|---|---|
| Aynı ağ | Oyunu `npm run dev` yerine `npx vite --host` ile başlat. İkiniz de terminalde yazan ağ adresini açın, örneğin `http://192.168.1.20:5180`. `localhost` ile kopyalanan davet arkadaşında açılmaz. |
| İnternet | İkiniz de [oyunu açın](https://nonamesoccer.com/play/). Odayı kuran **İNTERNET** seçsin. Katılan da aynı seçeneği işaretlesin veya gelen isteği kabul etsin. |
| Oda servisi yoksa | **ELLE BAĞLAN**. İkiniz de aynı sürümü kendi bilgisayarınızda açabilirsiniz. |

**Elle bağlantı.** Farklı yerlerdeyseniz önce ikiniz de **İNTERNET** seçin. Biriniz **KOD OLUŞTUR** der ve uzun kodu gönderir. Öteki onu yapıştırıp **BAĞLAN** der, çıkan yanıt kodunu geri yollar. İlk kişi yanıtı yapıştırıp **BAĞLAN** deyince bağlanırsınız. Kodlar cihazların ulaşılabileceği adresleri taşır ve tek bağlantı içindir. O sırada ekranı kapatmayın, yanıt 10 dakika içinde girilmelidir.

**Bağlantı.** Resmî sitede iki tarayıcı oda koduyla Supabase Realtime üzerinden buluşur. Bağlandıktan sonra oda kapanır. Arkadaşın IP adresini görebilir. **AYNI AĞ** maçında STUN ve TURN kullanılmaz. **İNTERNET** seçildiğinde oyun doğrudan bağlantı kuramazsa Cloudflare TURN üzerinden oynayabilir. Elle bağlantıda TURN kullanılmaz.

- Esc, P, START ya da F3 maçı ikiniz için durdurur, en çok 60 saniye. Durduran **DEVAM ET** deyince sürer. Sekme gizlenince de durur, pencereye odak kaybettirmek durdurmaz.
- Gol sevinci, tekrar ve devre arası iki tarafta aynı süreyi alır ve geçilemez. Yakın planlar, ağır çekim ve F8 çevrimiçinde yoktur.
- Bağlantı koparsa maç bekler, 20 saniyede dönmezse kapanır. Kupa, rekor ve maç seçimlerin değişmez.
- İki tarafta aynı sürüm gerekir, farklıysa maç başlamaz. İkiniz de sayfayı yenileyin. Sürümü Vite, maçı belirleyen kaynak dosyaların parmak izinden kendisi koyar ([tools/wire.ts](tools/wire.ts)), elle artırılan bir numara yoktur.

## Ayarlar (F3)

Maç sırasında açarsan oyun bekler. Sayfalar PgUp ve PgDn, kolda LB ve RB ile döner.

- **Ses.** Genel ses (M) ve menü müziği (N) açılıp kapanır. Tribün, maç sesleri, spiker ve müzik ayrı ayrı yüzdeyle ayarlanır. Spiker Türkçe, İngilizce ya da kapalı olabilir, menü dilinden bağımsızdır ve maçta da değişir. Müzik yalnız menüde çalar.
- **Görüntü.** Kamera, görüntü kalitesi ve menü dili. Kamera Yakın, Orta, Geniş ya da Panorama olur, Geniş ile başlar. Panorama açık oyunda yukarı aşağı kaymaz, iki taç çizgisini de hep gösterir. Kaliteyi ana menüde değiştir, uygulanınca sayfa yeniden açılır. Menü dili maç sırasında değişmez.
- **Sunum.** Sahaya çıkış, gol tekrarı, sinematikler ve gol videosu. Sinematikleri kapatırsan yakın planlar, özel gollerin ikinci açısı, maçın hareketi, maç sonu selamı ve maçın oyuncusu kartı gösterilmez. Gol tekrarını kapatırsan maçın hareketi ve özet de gelmez.
- **Oynanış.** Titreşim, pas hedefi, sıradaki oyuncu, topun ineceği yer ve tuş ipuçları.

**Oyuncu değişimi** ayarını Elle yaparsan savunmada oyuncuyu yalnız Q ya da LB değiştirir. Topu kazanan ve pası alan oyuncu yine sana geçer.

İlk açılışta menü ve spiker, tarayıcının birinci dili Türkçeyse Türkçe, değilse İngilizcedir. Kayıtlı seçimin ve adresteki `lang` ile `voice` bunun önüne geçer.

**Varsayılana dön** yalnız bu ekrandaki ayarları sıfırlar, spiker de tarayıcının diline döner. Menü dili, tuşlar, kupa, rekor ve maç seçimlerin kalır.

## Maç analizi ve xG

Devre arasında ya da maç sonunda Tab'a, kolda Y'ye bas. Oyun sürerken açılmaz. Sayfalar 1, 2, 3 ya da Q ve E ile, kolda LB ve RB ile döner. Tab ya da Esc, kolda B kapatır.

| Sayfa | Ne gösterir | Tuşlar |
|---|---|---|
| **1 Şutlar** | şut haritası, şut listesi, baskı grafiği | oklarla şutları gez |
| **2 Bölge ve Pas** | topun hangi bölgede tutulduğu, en güçlü pas bağları, kaybedilen paslar, sol, orta ve sağ payı | ← → takım, ↑ ↓ bütün takım ya da tek oyuncu, F ya da kolda X tüm, isabetli ve kayıp paslar |
| **3 Öne Çıkanlar** | en çok beş oyuncu ve onları öne çıkaran işler | |

İkinci sayfada bir oyuncu seçersen bütün pasları çizilir, kalın çizgi şuta giden pastır. Haritadaki oyuncuya tıklamak da onu seçer. Üçüncü sayfaya gol, asist, değerli bir kurtarış ya da net bir fırsatı önlemek çıkarır, bunlar yoksa sayfa bunu söyler. Skor ve kulüp hesaba katılmaz, not verilmez.

**Maçın oyuncusu.** Maç bitince üçüncü sayfanın ilk sırasındaki oyuncudur, iki takımdan da çıkabilir. Maç sonu selamında takımı ekrana gelince numarası, adı ve en iyi bir iki işi birkaç saniye görünür, tuşa basman gerekmez. Gol, asist, kurtarış ya da net bir fırsatı önlemekle öne çıkan yoksa kart gelmez. Kart gelmeden selamı geçersen ya da kupayı kazanıp törene çıkarsan da kartı görmezsin, oyuncuya üçüncü sayfadan bakabilirsin.

**Maçın hareketi ve özet.** Maç bitince, selamdan önce maçın en iyi anı yaklaşık üç saniye gösterilir: gol, kurtarış, çizgiden çıkarılan top, direk ya da röveşatayla az farkla kaçan bir top. İki takımdan da çıkabilir, golsüz maçta kaleci de olabilir. Yeterince iyi bir an yoksa hiçbir şey gösterilmez. Kupayı kazanınca onun yerine doğrudan tören başlar. En az iki iyi an varsa sonuç panelinde **ÖZET** düğmesi çıkar, iki ile dört pozisyonu birer kez oynatıp panele döner. Özette en iyi an hep kalır, aynı oyuncunun benzer vuruşları geri düşer, çekişmeli maçın geç golleri öne çıkar. Antrenmanda ve çevrimiçi maçta ikisi de yoktur.

xG, vuruş anındaki pozisyonun gole dönüşme olasılığıdır. 0,30 değeri, benzer on şuttan yaklaşık üçünün gol olduğu anlamına gelir. Mesafe, açı, rakip baskısı, kaleci ve vuruş türü hesaba katılır. Yüksek xG'ye rağmen gol yoksa fırsatlar kaçmıştır. Değerler bu oyunun maçlarına göre ayarlanmıştır, gerçek futbol istatistiği değildir. Seri penaltılar sayılmaz.

Devre arası ve maç sonu tablosundaki **pas isabeti**, ulaşan pasların denenenlere oranıdır. Bir arkadaşına ayakla, kafayla ya da elle bilerek gönderilen her top denemedir, orta ve taç da buna girer. S ya da W ile boşluğa oynanan top da sayılır, uzaklaştırma ve kaleci degajı sayılmaz. Topu ilk oynayan başka bir takım arkadaşıysa pas ulaşmıştır. Durdurması gerekmez, gelişine pas, şut ya da kafa vuruşu yeter. Önce rakip dokunursa, düdük çalarsa ya da topa pası veren kendisi yetişirse pas ulaşmamıştır.

## Pozisyonu notla sakla ve paylaş (F8)

F8 maçı dondurur ve son 20 saniyeyi alır. İstersen en çok 280 karakterlik not yaz. Enter kaydeder, Esc notsuz kaydeder. Kolda duraklatıp **POZİSYON İŞARETLE**'yi seç. **KAYITLAR** listesinde pozisyonu taktik tahtasında izleyebilir, indirebilir ya da silebilirsin.

| Tahtada | Oyun kolu | İş |
|---|---|---|
| Boşluk | A | oynat, durdur |
| ← → | yön tuşları ← → | bir kare, klavyede Shift ile on kare |
| | LB, RB | bir saniye |
| M | Y | işaretlediğin an |
| R / F / K | X / ↑ / ↓ | hız / yakın görünüm / kamera |

### Pozisyonu yeniden oyna

Açılış ekranında T'ye bas, **KAYITLAR**'dan pozisyonu **İZLE** ile aç. Tahtanın altındaki şeritten başla. Maçın içinden açtığın kayıt yalnız izlenir.

| Klavye | Oyun kolu | İş |
|---|---|---|
| P | SELECT | **SAHAYA DÖN**, tahtada durduğun kareden oyna |
| S | LT | **ŞUTTAN ÖNCE**, tahtayı şuttan yaklaşık yarım saniye öncesine getirir |
| N | RT | **EN YAKIN KARE**, tahtayı oynanabilen en yakın ana getirir |
| T | L3 | **TARAF**, hangi takımı oynayacağını seç |

Sahada herkes yerinde bekler, Enter ya da A ile oyun başlar. Oynarken Enter ya da SELECT başa döndürür. Gol, aut, faul, ofsayt ya da kalecinin topu tutması denemeyi bitirir, herkes yerine döner. Kayda F8 ile, kolda duraklatıp **KAYDA DÖN** ile dönersin. Aynı ekrandaki **ANA MENÜ** açılışa götürür.

- **Ne zaman olur.** Top oyundayken. Oyun durmuşsa, şut yoldaysa, top kalecideyse ya da ikili mücadele sürüyorsa oyun en yakın uygun kareden başlar, şerit nedenini ve atlanan süreyi yazar. İki kişilik maçın kaydını da tek başına oynarsın. Bozuk kayıt oynanmaz.
- **Neden tam geri sarma değildir.** Kayıttan oyuncuların yeri, yönü ve hızı ile top alınır. Kulüpler, hava, diziliş, zorluk, skor ve dakika da ona göre kurulur. Oyuncuların kararları yeniden başlar, bu yüzden aynı pozisyon başka türlü bitebilir. Oynadığın maç, kayıt ve notun değişmez.

### Sakla ve paylaş

Kayıtlar yalnız bu tarayıcıda durur, hiçbir yere yüklenmez. En yeni 24 kayıt tutulur, saklamak istediğini indir. Paylaşmak için indirdiğin `.json` dosyasını gönder. Oyunun içinde dosya açma yoktur. Gelen dosyayı proje klasöründe şu komutla incele.

```
node tools/marks.ts pozisyon.json
```

Komut pozisyonu özetler ve dosyanın yanına tarayıcıda tek başına açılan bir `.html` tahtası yazar. Proje kurulu olmayan birine bu `.html` dosyasını gönderebilirsin. `--an -1.5` işaretten 1,5 saniye öncesini özetler, `--en` İngilizce yazar. Farklı kayıt sürümünden gelen dosya açılmaz.

## Son golün videosu (F7)

Video kaydı kapalı gelir. Golden önce F7 ile ya da Ayarlar'dan aç, seçimin hatırlanır. Golden sonra duraklatma, devre arası ya da maç sonu ekranında **SON GOLÜ İNDİR** düğmesine bas.

- Dosya oyunun sesiyle birlikte `.webm` biçimindedir, en çok 1280×720 ve saniyede 30 karedir. Mikrofon kaydedilmez.
- Yalnız son gol tutulur. Yeni gol ya da yeni maç öncekinin yerini alır, bu yüzden beğendiğini hemen indir.
- Video hiçbir yere yüklenmez. Seri penaltılar kaydedilmez.
- Tarayıcının WebCodecs ve AudioWorklet desteği ile `localhost` ya da `https` adresi gerekir. Destek yoksa oyun bunu söyler. Hazır testler Chrome kullanır.

## Kurallar

IFAB oyun kurallarının sahada karşılığı olanları uygulanır. Ayrıntılar [src/game/rules.ts](src/game/rules.ts) dosyasındadır, köşeli parantezdeki sayılar kural numarasıdır.

- Ofsayt (taç, korner ve kale vuruşu hariç), yardımcı hakem bayrağı ve donmuş görüntüde ofsayt çizgisi
- Avantaj, sarı, ikinci sarı ve kırmızı kart, bariz gol şansı, eksik oyuncuyla devam (takım 7 kişinin altına düşürülmez, kaleci atılmaz)
- Direkt ve endirekt serbest vuruş, geri pas, kaleciye 8 saniye (aşarsa korner), elle oynama
- Vuruşu kullananın topa ikinci kez dokunamaması, taçtan ve endirektten doğrudan gol olmaması
- Barajda 9,15 m, taçta 2 m, hakem atışında 4 m mesafe, hücumcu barajdan 1 m uzakta
- Hakeme çarpan topta hakem atışı, kaybolan süre kadar uzatma dakikası, uzatma devreleri ve seri penaltılar

Oyuncu değişikliği ve itiraz kartı yoktur.

## Adres parametreleri

Adresteki değer kayıtlı seçimin önüne geçer ama kaydedilmez. Aynı şeyi menüden değiştirirsen senin seçimin geçerli olur.

| Parametre | Değerler |
|---|---|
| `mode` | `cup` kupa, `single` tek kişilik hızlı maç, `versus` karşılıklı, `coop` aynı takım |
| `home`, `rakip` | `0` ŞİMŞEK, `1` TORMENTA, `2` RONIN, `3` FALKEN, `4` SIMBA CITY, `5` MOLEN, `6` MILLBEE, `7` ARNO |
| `zorluk` | `0` kolay, `1` orta, `2` zor |
| `sure` | bir devrenin saniyesi |
| `time` | `day`, `evening`, `night` |
| `yagmur` | `0` açık, `1` yağmur, `2` kar |
| `draw` | `draw` berabere, `extra` uzatma ve penaltılar, `pens` penaltılar |
| `lang` | `tr`, `en` menü dili |
| `voice` | `tr`, `en`, `off` spiker |
| `q` | `low`, `medium`, `high` görüntü kalitesi |
| `intro`, `replay`, `cinema`, `video` | `1` açık, `0` kapalı |
| `switch` | `auto`, `manual` oyuncu değişimi |
| `showPass`, `showChange`, `showLand`, `showHints` | `1` açık, `0` kapalı |
| `seed` | aynı koşulları yinelemek için sayı |
| `auto` | değer istemez, maçı bilgisayar oynar |

| Örnek | Sonuç |
|---|---|
| [`/?mode=single&home=0&rakip=3&time=evening&yagmur=1&draw=extra`](http://localhost:5180/?mode=single&home=0&rakip=3&time=evening&yagmur=1&draw=extra) | ŞİMŞEK - FALKEN, akşam, yağmur, eşitlikte uzatma |
| [`/?mode=versus&home=1&rakip=2`](http://localhost:5180/?mode=versus&home=1&rakip=2) | iki kişi karşılıklı, TORMENTA - RONIN |
| [`/?mode=coop&zorluk=0`](http://localhost:5180/?mode=coop&zorluk=0) | iki kişi aynı takımda, kolay |
| [`/?lang=en&voice=tr`](http://localhost:5180/?lang=en&voice=tr) | İngilizce menü, Türkçe spiker |
| [`/?intro=0&replay=0&cinema=0`](http://localhost:5180/?intro=0&replay=0&cinema=0) | kısa sunum |
| [`/?switch=manual&showHints=1`](http://localhost:5180/?switch=manual&showHints=1) | elle oyuncu değişimi, tuş ipuçları açık |
| [`/?auto&sure=60&time=day`](http://localhost:5180/?auto&sure=60&time=day) | bilgisayarın oynadığı kısa gündüz maçı |

## Geliştirme

| Komut | İş |
|---|---|
| `npm run dev` | geliştirme sunucusu |
| `npm run typecheck` | tür denetimi |
| `npm run build` | `dist/` üretir, herhangi bir statik sunucuda ya da alt klasörde çalışır |
| `npm run preview` | üretilen sürümü yerelde açar |

- `src/game` simülasyon, kurallar, yapay zekâ ve kamera. Simülasyon saniyede 60 adımla ve aynı tohumla hep aynı biçimde çalışır.
- `src/render` stadyum, çim, seyirci ve efektler. `src/player` oyuncu modeli ve animasyon. `src/audio` saha, tribün, spiker ve müzik.
- `src/ui` açılış ekranı, maç içi göstergeler, tuşlar, ayarlar ve analiz. `src/training` antrenman, `src/marks` F8 kayıtları, `src/video` gol videosu, `src/core` girdi ve ortak araçlar.
- `src/net` çevrimiçi maç. Oda servisi `npm run dev` ve `npm run preview` içinde hazırdır, `dist/` içinde yoktur. Resmî sitede [Supabase ve Cloudflare](../rooms/README.md) kullanılır. Kendi statik sunucunda kısa kodlar için `node tools/rooms.mjs` ayrıca çalışmalı, web sunucusu `/api/rooms` isteklerini ona iletmelidir. STUN, TURN ve vekil sunucu ayarları [tools/rooms.mjs](tools/rooms.mjs) dosyasının başında yazar.
- Maç seçimleri [src/match.ts](src/match.ts), kupa [src/cup.ts](src/cup.ts), dizilişler [src/formations.ts](src/formations.ts), sunum [src/presentation.ts](src/presentation.ts) dosyasındadır. Seçimler tarayıcıda `sd.` ile başlayan adlarla saklanır.

### Ses ve görsel kaynaklar

- Maç sesleri (`sound.*`) ElevenLabs ile bu oyun için üretildi.
- Türkçe (`voice.*`) ve İngilizce (`voice-en.*`) spiker paketleri 1.024 Türkçe ve 1.042 İngilizce kayıt içeriyor. İlk 1.880 kayıt yapımcının önceki futbol oyunundan alındı. Bu sürüm için 186 yeni kayıt eklendi. Ayrıntılar [voice-credits.txt](public/assets/voice-credits.txt) dosyasındadır.
- Oyun logosu `brand/logo.png` dosyasındadır. Saha kenarı ve üst tribün panolarındaki altı reklam (`sponsors/*.svg`) Volosoft'un markalarıdır ve başka kullanım için lisanslanmamıştır, ayrıntısı [CREDITS.md](public/assets/sponsors/CREDITS.md) dosyasındadır.
- Hepsi `public/assets` içinde statik dosyadır. Oyun dış ses hizmeti ya da API anahtarı istemez. Maç sesleri yüklenemezse sentezlenen sesler çalar, spiker yüklenemezse maç onsuz sürer.
- `art/build_sound.py` maç seslerini, `art/pack_commentary.py` spiker kayıtlarını paketler. İkisi de yeni ses üretmez ve libopus destekli ffmpeg ister, ilki ayrıca numpy kullanır. Kaynak kayıtlar depoya dahil değildir.
- `bash art/build_player.sh` oyuncu, kaleci ve saçları, `bash art/build_world.sh` iki stadyumu ve çimi `public/assets` içine üretir. Blender 5.3 ve ImageMagick gerekir.
- İki stadyum vardır. Tormenta, Falken, Molen ve Millbee dört dik tribünlü kompakt statta, öbür dört kulüp büyük yuvarlak statta oynar, dağılım [src/render/grounds.ts](src/render/grounds.ts) içindedir. Kompakt statın ölçüleri [src/render/compact-data.json](src/render/compact-data.json) dosyasından gelir, onu hem oyun hem `art/build_compact.py` okur, değişince betiği Blender'da yeniden çalıştır. İki paket de açılışta yüklenir, ev sahibi değişince yalnız biri gizlenip öbürü gösterilir.

## Test komutları

`.ts` araçları Node.js 24.24.0 ile çalışır. Çoğu `.mjs` aracı kurulu Chrome'u ve açık bir `npm run dev` sunucusunu ister, başka adres `BASE` ortam değişkeniyle verilir. Her aracın seçenekleri kendi dosyasının başında yazar. Tabloda yalnız adı geçen araçları `node tools/<ad>` ile çalıştır.

Hızlı bir ilk denetim için şunlarla başla.

```
npm run typecheck
node tools/match.ts
node tools/bindings.ts
node tools/localplay.ts
```

`node tools/firstkick.mjs` Chrome'da ilk girişi, yenilemeyi ve paralel derlemesiz açılışı tek Enter ile başlama vuruşuna kadar dener, süreleri yalnız yazar.

| Konu | Tarayıcısız | Chrome'da |
|---|---|---|
| Menü, tuş, ayar, dil | `lobby.ts`, `match.ts`, `clubs.ts` (sekiz kulüp), `bindings.ts`, `padprofiles.ts`, `preferences.ts`, `languages.ts` | `lobby.mjs`, `options.mjs`, `binds.mjs`, `preferences.mjs`, `languages.mjs` |
| Uçtan uca maç | | `keys.mjs`, `flow.mjs`, `cup.mjs`, `play.mjs <klasör>`, `hitch.mjs` |
| Antrenman | `drills.ts` (altı egzersiz), `retake.ts` (F8 pozisyonunu yeniden oynama), `givego.ts` (ver-kaç) | |
| İki kişi | `localplay.ts`, `handoff.ts`, `seat.ts`, `mirror.ts`, `partner.ts` (paslaşma), `idleduel.ts` (yerinde duranın topu) | `localpad.mjs` |
| Çevrimiçi | `roomtest.mjs` (oda, davet, elle bağlantı), `wireversion.mjs` (sürüm), `netpad.ts` (P2'nin tuşları), `netmatch.ts`, `lockstep.ts`, `lockcheck.ts`, `lockedge.ts` (röveşatanın anı), `lockplays.ts`, `simmath.ts` | |
| Yardımlar, oyuncu seçimi | `guides.ts`, `selection.ts`, `next.ts`, `pick.ts`, `staywith.ts` | `guides.mjs` |
| Pas, kontrol, koşu | `pass.ts`, `passspeed.ts`, `touch.ts`, `trap.ts`, `runs.ts`, `room.ts`, `wing.ts`, `offer.ts`, `choices.ts`, `decisions.ts` (kısa karar örnekleri; tam maç örneklemi `--matches`), `weave.ts`, `aimpass.ts`, `dummy.ts`, `switchplay.ts`, `breakout.ts` (iki kişinin presinden çıkış ve topu alanın sonraki hamlesi), `pairpress.ts` (aynı takımdaki iki kişi birlikte basınca uyanma, başka kimseyi etkilememe) | |
| Şut ve hava topu | `finishing.ts`, `aim.ts`, `kickangles.ts`, `shotmap.ts`, `diagonal.ts`, `flankshot.ts`, `air.ts`, `reflex.ts`, `brush.ts`, `dupe.ts`, `headplay.ts` | |
| Çalım ve ikili mücadele | `skillmove.ts`, `duelprobe.ts`, `duels.ts`, `clash.ts`, `pressduel.ts`, `contest.ts`, `reaction.ts`, `fairplay.ts`, `shoulderplay.ts`, `blockcarry.ts` (şuta atlayan rakibin yanından geçme) | |
| Korner ve frikik | `corner.ts`, `lastcorner.ts` (son kornerde kaleci), `freekick.ts` | |
| Kaleci ve penaltı | `penalties.ts`, `penread.ts`, `penstance.ts`, `distribution.ts`, `rebounds.ts`, `afterparry.ts`, `secondball.ts`, `ownline.ts` (kendi çizgisine dönen savunmacı), `miss.ts`, `closing.ts`, `cover.ts`, `reach.ts`, `keepertouch.ts` (12-25 m şutta dokunuş ve kalecinin ters adımı, önceki sürümle yan yana) | |
| Kale ve saha çevresi | `inside.ts`, `perimeter.ts` | |
| Denge, taktik ve kurallar | `beginner.ts 24`, `levels.ts`, `rally.ts`, `midfield.ts`, `balance.ts`, `human.ts`, `tempo.ts`, `pace.ts`, `shape.ts`, `cards.ts`, `whistles.ts`, `lastattack.ts` (SON TOP), `kickoff.ts` | |
| Ses ve spiker | `commentator.ts`, `phrases.ts`, `timing.ts`, `latecall.ts`, `variety.ts`, `evenpace.ts`, `finalword.ts`, `verdict.ts`, `advantage.ts`, `breakaway.ts`, `solo-call.ts`, `wallvoice.ts`, `terrace.ts` | `sound.mjs` |
| Maç istatistikleri | `passcount.ts`, `credited.ts`, `bookings.ts` | |
| Analiz, F8, gol videosu | `analysis.ts`, `territory.ts` (2. ve 3. sayfa), `marks.ts`, `capture.ts`, `tails.ts` | `insight.mjs`, `marks.mjs`, `video.mjs`, `tails.mjs` |
| Tören ve hareket | `bow.ts`, `contacts.ts 6`, `steady.ts`, `reel.ts` (maçın hareketi ve özet) | `parade.mjs`, `snaps.mjs`, `gait.mjs`, `contact.mjs`, `motion.mjs`, `bench.mjs` |
| Görüntü | `expressions.ts`, `turf.ts`, `supporters.ts`, `tifo.ts` (kart koreografisi ve atkılar), `daylight.ts`, `netlook.ts` (ağın görünüşü ve çimdeki gölgesi), `woodwork.ts` (direkler, halatlar ve bağlar) | `line.mjs`, `pops.mjs`, `film.mjs`, `acts.mjs`, `goal.mjs`, `sets.mjs`, `shots.mjs`, `faces.mjs`, `looks.mjs` |

Kamera, tribün, gol ve kurtarış tekrarı, maçın hareketi, tören, gol sevinci, taç, vücut hareketi, kaleci bakışı, yakından gelen yüksek top, gol çizgisi, depar, omuz teması, kale önünde seken top, kulüp eşitliği, oyun biçimi değişirken topsuz oyuncular, özet seçimi, top kapılırken basılan tuş, uzaktan alçak orta ve kayarak müdahale araçları ek bir Node seçeneği ister. `miss.ts` ve `skillmove.ts` onsuz da çalışır, ama ilki gol törenli, ikincisi iskeletli bölümünü atlar.

```
node --experimental-transform-types tools/framing.mjs
node --experimental-transform-types tools/highlights.mjs
node --experimental-transform-types tools/parade.ts
node --experimental-transform-types tools/tracking.ts
node --experimental-transform-types tools/goalline.ts
node --experimental-transform-types tools/netreturn.ts
node --experimental-transform-types tools/netcam.ts
node --experimental-transform-types tools/goalframe.ts
node --experimental-transform-types tools/keeperframe.ts
node --experimental-transform-types tools/flightview.ts
node --experimental-transform-types tools/secondlook.ts
node --experimental-transform-types tools/samelook.ts
node --experimental-transform-types tools/far.ts
node --experimental-transform-types tools/lens.ts
node --experimental-transform-types tools/cheer.ts
node --experimental-transform-types tools/retrieve.ts
node --experimental-transform-types tools/throwpose.ts
node --experimental-transform-types tools/brace.ts
node --experimental-transform-types tools/plant.ts
node --experimental-transform-types tools/glide.ts
node --experimental-transform-types tools/stride.ts
node --experimental-transform-types tools/thanks.ts
node --experimental-transform-types tools/skillmove.ts
node --experimental-transform-types tools/sprintprobe.ts
node --experimental-transform-types tools/jostle.ts
node --experimental-transform-types tools/rescue.ts
node --experimental-transform-types tools/headsave.ts
node --experimental-transform-types tools/headform.ts
node --experimental-transform-types tools/facelight.ts
node --experimental-transform-types tools/kitform.ts
node --experimental-transform-types tools/refkit.ts
node --experimental-transform-types tools/handfit.ts
node --experimental-transform-types tools/grandstand.ts
node --experimental-transform-types tools/grounds.ts
node --experimental-transform-types tools/refinshot.ts
node --experimental-transform-types tools/savecut.ts
node --experimental-transform-types tools/reel.ts
node --experimental-transform-types tools/reelchoice.ts
node --experimental-transform-types tools/fairclubs.ts
node --experimental-transform-types tools/sharedspace.ts
node --experimental-transform-types tools/stealpress.ts
node --experimental-transform-types tools/longcross.ts
node --experimental-transform-types tools/tackleboot.ts
node --experimental-transform-types tools/slideprobe.ts
node --experimental-transform-types tools/storytouch.ts
node --experimental-transform-types tools/storywood.ts
node --experimental-transform-types tools/storywhy.ts
```

`headform.ts` paketlenmiş başların üçgenlerini, gözünü, kulağını, sakalını ve saç çizgisini ölçer. `art/body.py`, `art/build_player.py` ya da `src/player/visage.ts` değişince çalıştır. `kitform.ts` aynısını eller, eldiven, krampon ve kıyafet kenarları için yapar; bağ, bilek bandı ve avucu `src/player/cloth.ts` ile yontunun aynı yerinde arar. `handfit.ts` başparmak derisinin kendi kemiklerinde olduğunu ve başını tutan ellerin her saça değdiğini ölçer; el, baş ya da saç değişince çalıştır.

`facelight.ts` gece yerden izlenen golcünün yüz, göz ve saç ışığını eski ışıkla nokta nokta karşılaştırır; gündüzün, maç kamerasının ve çok yakın portrenin birebir aynı kaldığını da gösterir. `visage.ts` içindeki `fill` ya da saçın ışığı değişince çalıştır.

`refkit.ts` hakem formasını denetler: koltuk altında renk kesilmez, uzaktan sade kalır, kart gerçekten göğüs cebinden çıkar, sırtında numara yoktur. Önceki bir kopyanın klasörü verilirse bütün kulüp formalarını onunla karşılaştırır.

`grounds.ts` iki stadı denetler: kimin nerede oynadığını, birinden öbürüne geçişi ve kompakt statın gerçek paketini kameralarla, seyirciyle ve ışıkla birlikte. Paket üretilmeden çalışmaz.

Kayarak müdahalede sınırları `tackleboot.ts` denetler, `slideprobe.ts` yalnız en kötü örnekleri yazar.

`flightview.ts` gol tekrarında uçan kalecinin başının ve uzanan eldiveninin kendi bacaklarının arkasında kalıp kalmadığını ölçer, aynı golü uçuşu bilmeyen seçimle yan yana koyar. `src/game/highlight.ts`, `src/game/story.ts` ya da kalecinin uçuş klipleri değişince çalıştır. `secondlook.ts` birkaç saniyede yalnız ikinci açıyı denetler: uçuşu kaybediyorsa ilkinden ayrı, okunan bir yere geçmeli, kaybetmiyorsa yerinde kalmalı. `samelook.ts` açı aramasının kısa yollarını denetler: filme alınmadan elenen yerler sonucu değiştirmemeli. Oyunun önceki bir kopyasının klasörü verilirse bütün açıları onunla bit bit karşılaştırır ve iki sürümün işini ve süresini yan yana yazar; yalnız hız için yapılan değişikliklerden sonra böyle çalıştır.

Gol tekrarında topa kimin dokunduğunun doğru okunduğunu `storytouch.ts` elle çizilmiş pozisyonlarda denetler: hem görmesi gerekenlerde hem uydurmaması gerekenlerde. `storywood.ts` direk dibine maçın kendi fiziğiyle yüzlerce şut atar: direkten giren tanınmalı, yalnız ağa giren direk sayılmamalı; `src/game/mouth.ts` ya da `Sim.moveBall` değişince de çalıştır. `storywhy.ts` yalnız gösterir: verilen maçlarda dönen ve seken her gol için maçın söylediği ile tekrarın okuduğu yan yana.

`board.ts` sahadaki dizilişi dosyaya yazar, `board.py` onu çizer.
