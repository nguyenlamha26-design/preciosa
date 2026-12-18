// Mã quốc gia ISO 3166-1 theo châu lục. Tên lấy từ Intl.DisplayNames theo ngôn ngữ đang chọn.
const CHAU_LUC = {
  'chau-a': 'AF AM AZ BH BD BT BN KH CN CY GE IN ID IR IQ IL JP JO KZ KW KG LA LB MY MV MN MM NP KP OM PK PS PH QA SA SG KR LK SY TW TJ TH TL TR TM AE UZ VN YE HK MO',
  'chau-au': 'AL AD AT BY BE BA BG HR CZ DK EE FI FR DE GR HU IS IE IT XK LV LI LT LU MT MD MC ME NL MK NO PL PT RO RU SM RS SK SI ES SE CH UA GB VA',
  'chau-phi': 'DZ AO BJ BW BF BI CV CM CF TD KM CG CD CI DJ EG GQ ER SZ ET GA GM GH GN GW KE LS LR LY MG MW ML MR MU MA MZ NA NE NG RW ST SN SC SL SO ZA SS SD TZ TG TN UG ZM ZW',
  'bac-my': 'AG BS BB BZ CA CR CU DM DO SV GD GT HT HN JM MX NI PA KN LC VC TT US PR',
  'nam-my': 'AR BO BR CL CO EC GY PY PE SR UY VE',
  'dai-duong': 'AU FJ KI MH FM NR NZ PW PG WS SB TO TV VU'
};

// Mã ISO 3166-1 alpha-3 (dùng để tải bản đồ vùng của từng nước từ geoBoundaries).
const ISO3 = Object.fromEntries('AF:AFG AM:ARM AZ:AZE BH:BHR BD:BGD BT:BTN BN:BRN KH:KHM CN:CHN CY:CYP GE:GEO IN:IND ID:IDN IR:IRN IQ:IRQ IL:ISR JP:JPN JO:JOR KZ:KAZ KW:KWT KG:KGZ LA:LAO LB:LBN MY:MYS MV:MDV MN:MNG MM:MMR NP:NPL KP:PRK OM:OMN PK:PAK PS:PSE PH:PHL QA:QAT SA:SAU SG:SGP KR:KOR LK:LKA SY:SYR TW:TWN TJ:TJK TH:THA TL:TLS TR:TUR TM:TKM AE:ARE UZ:UZB VN:VNM YE:YEM HK:HKG MO:MAC AL:ALB AD:AND AT:AUT BY:BLR BE:BEL BA:BIH BG:BGR HR:HRV CZ:CZE DK:DNK EE:EST FI:FIN FR:FRA DE:DEU GR:GRC HU:HUN IS:ISL IE:IRL IT:ITA XK:XKX LV:LVA LI:LIE LT:LTU LU:LUX MT:MLT MD:MDA MC:MCO ME:MNE NL:NLD MK:MKD NO:NOR PL:POL PT:PRT RO:ROU RU:RUS SM:SMR RS:SRB SK:SVK SI:SVN ES:ESP SE:SWE CH:CHE UA:UKR GB:GBR VA:VAT DZ:DZA AO:AGO BJ:BEN BW:BWA BF:BFA BI:BDI CV:CPV CM:CMR CF:CAF TD:TCD KM:COM CG:COG CD:COD CI:CIV DJ:DJI EG:EGY GQ:GNQ ER:ERI SZ:SWZ ET:ETH GA:GAB GM:GMB GH:GHA GN:GIN GW:GNB KE:KEN LS:LSO LR:LBR LY:LBY MG:MDG MW:MWI ML:MLI MR:MRT MU:MUS MA:MAR MZ:MOZ NA:NAM NE:NER NG:NGA RW:RWA ST:STP SN:SEN SC:SYC SL:SLE SO:SOM ZA:ZAF SS:SSD SD:SDN TZ:TZA TG:TGO TN:TUN UG:UGA ZM:ZMB ZW:ZWE AG:ATG BS:BHS BB:BRB BZ:BLZ CA:CAN CR:CRI CU:CUB DM:DMA DO:DOM SV:SLV GD:GRD GT:GTM HT:HTI HN:HND JM:JAM MX:MEX NI:NIC PA:PAN KN:KNA LC:LCA VC:VCT TT:TTO US:USA PR:PRI AR:ARG BO:BOL BR:BRA CL:CHL CO:COL EC:ECU GY:GUY PY:PRY PE:PER SR:SUR UY:URY VE:VEN AU:AUS FJ:FJI KI:KIR MH:MHL FM:FSM NR:NRU NZ:NZL PW:PLW PG:PNG WS:WSM SB:SLB TO:TON TV:TUV VU:VUT'.split(' ').map((p) => p.split(':')));

const QuocGia = (() => {
  const bo = {};
  const co = (ma) => String.fromCodePoint(...[...ma].map((c) => 0x1F1E6 + c.charCodeAt(0) - 65));
  function danhSach(langue) {
    if (bo[langue]) return bo[langue];
    let ten = null;
    try { ten = new Intl.DisplayNames([langue], { type: 'region' }); } catch (e) { /* trình duyệt cũ */ }
    const ds = [];
    for (const [chau, chuoi] of Object.entries(CHAU_LUC)) {
      for (const ma of chuoi.split(' ')) {
        let t = null;
        if (ten) { try { t = ten.of(ma); } catch (e) { /* bỏ qua */ } }
        ds.push({ ma, ten: t && t !== ma ? t : (ma === 'XK' ? 'Kosovo' : ma), chau, co: co(ma) });
      }
    }
    ds.sort((a, b) => a.ten.localeCompare(b.ten, langue));
    return (bo[langue] = ds);
  }
  return {
    danhSach,
    tim: (ma, langue) => danhSach(langue).find((q) => q.ma === ma),
    chau: Object.keys(CHAU_LUC),
    iso3: (ma) => ISO3[ma],
    soTheoChau: (chau) => CHAU_LUC[chau].split(' ').length,
  };
})();
