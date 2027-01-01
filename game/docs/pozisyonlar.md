# Pozisyon işaretleme

Maçta **F8**, ya da duraklatma panelindeki **POZİSYON İŞARETLE** düğmesi (kumandada DEVAM'dan bir sola). Oyun durur, son 20 saniye olduğu gibi alınır.

| | Klavye | Kumanda |
| --- | --- | --- |
| Notla kaydet | not yaz, Enter | KAYDET, A |
| Notsuz kaydet | Esc | NOTSUZ KAYDET |
| Kaydetmeden dön | VAZGEÇ | B |
| Eski kayıtlar: izle, indir, sil | KAYITLAR | KAYITLAR |

F8 ile açılan notta, not bitene kadar kumandalar bir şey yapmaz. Gol tekrarında o sırada ekranda olan kare işaretlenir. Duraklatmadan açıldıysa duraklatmaya dönülür.

Kayıtlar yalnız bu tarayıcıda durur, son 24 tanesi saklanır. Göndermek ya da uzun süre saklamak için **İNDİR**. Tarayıcı saklayamazsa oyun bunu söyler ve dosyayı indirmeyi önerir. Hiçbir şey internete gönderilmez.

## İndirilen dosyayı açmak

```
node tools/marks.ts pozisyon_simsek-ronin_2-1_63dk_2026-12-25_21-30-05.json
node tools/marks.ts <dosya> --an -1.5     # raporu işaretten 1,5 sn öncesi için yaz
node tools/marks.ts <dosya> --en          # İngilizce
```

Dosyayı doğrular, o anı yazıyla anlatır ve yanına aynı adla bir `.html` yazar. Sayfa tek dosyadır, internetsiz açılır.

Tahtada: Boşluk oynat, ← → bir kare (Shift ile 10), M işarete dön, R hız, F yakın, K maç kamerasının gördüğü alan, oyuncuya tıklayınca onun değerleri. Alttaki eksende topun yüksekliği ve olaylar var, sürüklenebilir.

## Kayıtta ne var

Simülasyonun her adımı (60 Hz) için 611 sayı: top, 22 oyuncu ve hakemlerin yeri, hızı, yönü, durumu; topun sahibi ve hedefi; vuruşlar; skor ve saat; iki kişinin oyuna verilen yön ve düğmeleri; maç kamerası. Ayrıca kadrolar, olaylar, tohum, zorluk ve oyunun sürümü. Klavyeden yalnız oyuna giden girdiler alınır, not ekranındaki tuşlar alınmaz.

Kayıt **yeniden hesaplanmaz**, yazılan değerler gösterilir. Bu yüzden oyunun fiziği sonradan değişse de aynı pozisyon görünür.

Açılırken biçim, boyut, sağlama toplamı ve kare sırası denetlenir. Tutmayan dosya açılmaz, nedeni yazılır. Sağlama toplamı bozulmayı yakalar, imza değildir.

Sütunların anlamı değişirse `src/marks/format.ts` içindeki `VERSION` artırılır. Yalnız sütun ekleniyorsa sürüm aynı kalır, yeni sütun `NEED` listesine konmaz.

## Testler

```
node tools/marks.ts                        # kayıt, dosya, not ekranı, tahta; tarayıcısız
BASE=http://localhost:5180/ node tools/marks.mjs [ekran görüntüsü klasörü]
```
