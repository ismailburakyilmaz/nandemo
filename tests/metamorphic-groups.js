// Metamorfik test grupları: her grupta aynı niyetin farklı yazımları var.
// Hem çevrimdışı testte hem canlı değerlendirmede kullanılır.
export const METAMORPHIC_GROUPS = [
  ['istanbul hava durumu', 'İstanbul hava durumu', 'İSTANBUL HAVA DURUMU', '  istanbul    hava durumu  ', 'istanbul hava durumu!!!', 'İstanbul hava durumu?'],
  ['günde 8 bardak su', 'Günde 8 bardak su.', 'GÜNDE 8 BARDAK SU', 'günde   8 bardak su …'],
  ['15 ocak 09:00 final sınavıma geri sayım', '15 Ocak 09:00 FİNAL SINAVIMA geri sayım', '15 ocak 09:00 final sınavıma geri sayım!'],
];
