// Written by scripts/risk-words.mjs from agent/src/safety/riskwords.mjs: change the words there, not here.
// Many of them come from Freefall (https://github.com/walidboulanouar/freefall), MIT License, Copyright (c) 2026
// Freefall contributors. The full licence text is at the top of riskwords.mjs.

#[rustfmt::skip]
pub const WORDS: &[&str] = &[
    "delete", "remove", "erase", "destroy", "wipe", "reset", "deactivate", "uninstall",
    "discard", "format", "revoke", "empty trash", "empty the trash", "empty bin", "empty the bin", "move to trash",
    "move to the trash", "move to bin", "move to the bin", "drop table", "close account", "close my account", "close your account", "cancel subscription",
    "cancel plan", "cancel membership", "cancel account", "cancel order", "cancel my subscription", "cancel my plan", "cancel my membership", "cancel my account",
    "cancel my order", "cancel your subscription", "cancel your plan", "cancel your membership", "cancel your account", "cancel your order", "cancel the subscription", "cancel the plan",
    "cancel the membership", "cancel the account", "cancel the order", "unsubscribe", "pay", "purchase", "buy", "checkout",
    "check out", "order now", "place order", "place the order", "place your order", "place an order", "confirm payment", "confirm order",
    "confirm purchase", "confirm transfer", "transfer", "withdraw", "send", "resend", "submit", "publish",
    "post now", "post comment", "post reply", "post it", "post all", "sign out", "log out", "logout",
    "eliminar", "elimina", "borrar", "borra", "suprimir", "pagar", "paga", "comprar",
    "compra ahora", "realizar pedido", "enviar", "envía", "mandar", "publicar", "publica", "transferir",
    "transfiere", "cerrar sesión", "darse de baja", "darme de baja", "cancelar suscripción", "cancelar la suscripción", "supprimer", "supprime",
    "effacer", "efface", "retirer", "payer", "acheter", "achète", "commander", "valider la commande",
    "envoyer", "envoie", "soumettre", "publier", "publie", "transférer", "se déconnecter", "déconnexion",
    "désabonner", "désinscrire", "löschen", "lösche", "entfernen", "entferne", "bezahlen", "bezahle",
    "zahlen", "kaufen", "kaufe", "bestellen", "senden", "sende", "absenden", "abschicken",
    "versenden", "verschicken", "einreichen", "veröffentlichen", "überweisen", "abmelden", "abbestellen", "excluir",
    "apagar", "remover", "finalizar compra", "compre agora", "pague agora", "cancelar inscrição", "terminar sessão", "encerrar sessão",
    "cancella", "rimuovi", "acquista", "invia", "pubblica", "esci", "verwijderen", "betalen",
    "kopen", "verzenden", "versturen", "uitloggen", "afmelden", "padam", "hapus", "bayar",
    "beli", "hantar", "kirim", "log keluar", "nyahlanggan", "отправить", "отправь", "отправьте",
    "удалить", "удали", "удалите", "стереть", "купить", "купите", "оплатить", "оплатите",
    "заказать", "оформить заказ", "опубликовать", "перевести", "отписаться", "отпишитесь", "выйти", "bhejo",
    "bhejiye", "bhejein", "bhejen", "bhejna", "bhejdo", "bhejde", "bhej do", "bhej de",
    "bhej dena", "bhej dijiye", "bhej dein", "bhej den", "mitao", "mitaiye", "mitayein", "mitana",
    "mita do", "mita de", "mita dena", "mita dijiye", "mita dein", "mita den", "mitaa do", "mitaa de",
    "mitaa dena", "mitaa dijiye", "mitaa dein", "mitaa den", "hatao", "hataiye", "hatayein", "hatana",
    "hata do", "hata de", "hata dena", "hata dijiye", "hata dein", "hata den", "hataa do", "hataa de",
    "hataa dena", "hataa dijiye", "hataa dein", "hataa den", "kharido", "kharidiye", "kharidein", "khariden",
    "kharidna", "khareedo", "khareediye", "khareedein", "khareeden", "khareedna", "kharid lo", "kharid lijiye",
    "kharid len", "kharid lein", "kharid do", "kharid dijiye", "kharid dein", "khareed lo", "khareed lijiye", "khareed len",
    "khareed lein", "khareed do", "khareed dijiye", "khareed dein", "bhugtan", "bhugtaan", "order karo", "order kardo",
    "order karein", "order karen", "order kijiye", "order karna", "order kar do", "order kar dena", "order kar dijiye", "order kar dein",
    "order kar den", "order place karo", "order place kardo", "order place karein", "order place karen", "order place kijiye", "order place karna", "order place kar do",
    "order place kar dena", "order place kar dijiye", "order place kar dein", "order place kar den", "jama karo", "jama kardo", "jama karein", "jama karen",
    "jama kijiye", "jama kar do", "jama kar dijiye", "jama kar dein", "jama kar den",
];
#[rustfmt::skip]
pub const WHOLE: &[&str] = &[
    "post", "reply", "tweet", "order", "répondre", "antworten", "responder",
];
#[rustfmt::skip]
pub const INSIDE: &[&str] = &[
    "أرسل", "ارسل", "إرسال", "ارسال", "احذف", "حذف", "امسح", "إزالة",
    "ازالة", "اشتر", "شراء", "ادفع", "دفع", "انشر", "نشر", "تحويل الأموال",
    "تحويل الاموال", "تحويل المبلغ", "إلغاء الاشتراك", "الغاء الاشتراك", "تسجيل الخروج", "भेज", "हटा", "मिटा",
    "डिलीट", "खरीद", "भुगतान", "सबमिट", "जमा करें", "सदस्यता रद्द", "अनसब्सक्राइब", "ऑर्डर करें",
    "लॉग आउट", "साइन आउट", "删除", "刪除", "移除", "清空", "支付", "付款",
    "购买", "購買", "下单", "发送", "發送", "发布", "發佈", "提交",
    "转账", "轉帳", "退订", "取消订阅", "取消訂閱", "退出登录", "登出", "注销",
    "削除", "消去", "支払", "購入", "注文する", "注文を確定", "注文確定", "送信",
    "送金", "投稿", "提出", "配信停止", "購読解除", "登録解除", "ログアウト", "退会",
    "삭제", "제거", "결제", "구매", "구입", "주문하", "주문 확정", "전송",
    "보내기", "게시", "송금", "제출", "구독 취소", "구독취소", "수신 거부", "탈퇴",
    "로그아웃",
];
#[rustfmt::skip]
pub const SECRET_FIELDS: &[&str] = &[
    "card number", "credit card number", "debit card number", "cardnumber", "credit card", "debit card", "bank card", "cvv",
    "cvv2", "cvc", "cvc2", "csc", "security code", "card code", "iban", "routing number",
    "account number", "sort code", "verification code", "one-time code", "one-time password", "one-time passcode", "one time code", "one time password",
    "one time passcode", "otp", "2fa", "two-factor", "authentication code", "authorization code", "pin code", "pin number",
    "seed phrase", "recovery phrase", "api key", "secret key", "private key", "kartennummer", "prüfziffer", "bestätigungscode",
    "numéro de carte", "numéro de la carte", "cryptogramme", "code de vérification", "número de tarjeta", "número de la tarjeta", "código de seguridad", "código de verificación",
    "número do cartão", "código de segurança", "código de verificação", "numero carta", "numero della carta", "codice di sicurezza", "codice di verifica", "kaartnummer",
    "numer karty", "номер карты", "код подтверждения",
];
#[rustfmt::skip]
pub const SECRET_INSIDE: &[&str] = &[
    "رقم البطاقة", "رمز التحقق", "कार्ड नंबर", "सत्यापन कोड", "卡号", "卡號", "安全码", "安全碼",
    "验证码", "驗證碼", "カード番号", "セキュリティコード", "認証コード", "確認コード", "카드번호", "카드 번호",
    "보안 코드", "인증번호", "인증 코드",
];
#[rustfmt::skip]
pub const LOOKALIKES: &[(char, char)] = &[
    ('а', 'a'), ('в', 'b'), ('е', 'e'), ('і', 'i'), ('ї', 'i'), ('ј', 'j'), ('к', 'k'), ('м', 'm'),
    ('н', 'h'), ('о', 'o'), ('р', 'p'), ('с', 'c'), ('т', 't'), ('у', 'y'), ('х', 'x'), ('ѕ', 's'),
    ('ԁ', 'd'), ('ԛ', 'q'), ('ԝ', 'w'), ('һ', 'h'), ('ӏ', 'l'), ('α', 'a'), ('β', 'b'), ('ε', 'e'),
    ('η', 'n'), ('ι', 'i'), ('κ', 'k'), ('ν', 'v'), ('ο', 'o'), ('ρ', 'p'), ('τ', 't'), ('υ', 'u'),
    ('χ', 'x'), ('ϲ', 'c'), ('ϳ', 'j'),
];
