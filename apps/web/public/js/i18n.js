// Interfeys tillari. Yangi til qo'shish: shu obyektga yangi kalit (masalan, en) va LANGS ga nom.
// HTML'da: data-i18n="kalit" (matn), data-i18n-ph="kalit" (placeholder).

export const LANGS = { ko: '한국어', uz: "O'zbek" };

const dict = {
  ko: {
    'doc.title': 'PartFlow — 부품 창고',
    'tab.scan': '스캐너', 'tab.stock': '재고', 'tab.history': '입출고 이력', 'tab.catalog': '부품 목록', 'tab.train': 'AI 학습',

    'scan.step1': '부품 촬영', 'scan.step2': 'AI 인식 및 확인',
    'cam.label': '카메라', 'cam.placeholder': '카메라를 켜면 목록이 표시됩니다', 'cam.off': '카메라 꺼짐', 'cam.offNow': '카메라가 꺼졌습니다',
    'cam.on': '카메라 켜기', 'cam.stop': '카메라 끄기', 'cam.capture': '촬영', 'cam.upload': '사진 업로드',
    'cam.unsupported': '이 브라우저는 카메라를 지원하지 않습니다 (HTTPS 또는 localhost 필요)',
    'cam.failed': '카메라를 열 수 없습니다: {msg}', 'cam.none': '카메라를 찾을 수 없습니다', 'cam.n': '카메라 {n}',
    'cam.trainHint': '아래 [카메라 켜기]를 눌러 주세요',

    'pred.empty': '촬영하면 AI 인식 결과가 여기에 표시됩니다.', 'pred.next': '다음 부품을 촬영하세요.',
    'pred.notReady': 'AI가 준비되지 않았습니다 — 목록에서 부품을 직접 선택하세요.',
    'pred.untrained': 'AI가 아직 학습되지 않았습니다.', 'pred.untrainedHint': '부품을 직접 선택하세요 — 확인하면 사진이 학습 샘플로 저장됩니다.',
    'pred.unknown': '신뢰도 낮음: 목록에 없는 부품일 수 있습니다', 'pred.imgAlt': '촬영 이미지',

    'np.title': '새 부품 등록', 'np.cancel': '취소', 'np.save': '목록에 추가하고 선택', 'np.open': '+ 목록에 없는 부품',
    'np.added': '"{name}" 등록 완료 — 수량을 입력하고 확인하세요',

    'f.part': '부품', 'f.sku': '품번 (SKU)', 'f.unit': '단위', 'f.name': '품명', 'f.category': '분류', 'f.minStock': '안전 재고',
    'f.qty': '수량', 'f.operator': '작업자', 'f.note': '비고',
    'f.nameEn': '품명 (영문)', 'f.nameKo': '품명 (한국어)', 'ph.nameKo': '후륜 브레이크 패드',
    'ph.sku': 'BRK-PAD-R', 'ph.unit': 'pcs', 'ph.name': 'Rear Brake Pad', 'ph.category': 'Brake System', 'ph.operator': '이름', 'ph.note': '문서 번호, 공급업체…',
    'mv.in': '입고', 'mv.out': '출고', 'mv.learn': 'AI가 틀렸다면 이 사진을 학습 샘플로 저장', 'mv.confirm': '확인',
    'mv.selectPart': '— 부품 선택 —', 'mv.choosePart': '부품을 선택하세요',
    'mv.done': '{type}: {name} {qty} {unit} → 재고 {balance}', 'mv.learned': ' · AI 샘플 저장됨',

    'stock.title': '창고 재고', 'stock.search': '검색: 품명, 품번, 분류',
    'stock.kinds': '부품 종류', 'stock.units': '총 수량', 'stock.low': '재고 부족',
    'stock.reorder': '발주 필요', 'stock.ok': '충분', 'stock.notFound': '결과 없음',
    'th.sku': '품번', 'th.name': '품명', 'th.category': '분류', 'th.qty': '재고', 'th.min': '안전', 'th.status': '상태', 'th.unit': '단위',
    'th.samples': 'AI 샘플', 'th.time': '일시', 'th.part': '부품', 'th.type': '유형', 'th.amount': '수량', 'th.balance': '재고',
    'th.ai': 'AI 인식', 'th.operator': '작업자', 'th.note': '비고', 'th.sampleCount': '샘플',

    'hist.title': '입출고 이력', 'hist.all': '전체 부품', 'hist.empty': '아직 입출고 기록이 없습니다',
    'hist.correct': '정확', 'hist.corrected': '수정됨', 'hist.manual': '수동',

    'cat.addTitle': '새 부품 등록', 'cat.add': '등록', 'cat.title': '부품 목록', 'cat.added': '"{name}" 등록 완료',

    'train.title': 'AI 부품 학습',
    'train.desc': '부품마다 앞·뒤·옆 등 다양한 각도에서 10장 정도 촬영하세요. 부품이 화면 프레임 안에 크게 오도록 하고, 실제 작업장 조명에서 찍으면 인식률이 높아집니다. 사전 학습된 MobileNet이 특징을 추출하므로 재학습은 필요 없습니다.',
    'train.which': '학습할 부품', 'train.one': '샘플 촬영', 'train.burst': '5장 연속', 'train.files': '사진으로 학습',
    'train.check': 'AI 인식 테스트', 'train.checkResult': 'AI: {name} · {pct}', 'train.checkUnknown': '알 수 없음 — 샘플이 더 필요합니다',
    'train.checkEmpty': '아직 학습 샘플이 없습니다', 'train.progress': '{name}: {n}/{target}장', 'train.progressDone': '{name}: {n}장 ✓ 충분',
    'train.hintSpace': 'Space 키 = 촬영', 'train.tableHint': '행을 클릭하면 해당 부품이 선택됩니다.', 'train.clearConfirm': '"{name}"의 샘플 {n}장을 삭제할까요?',
    'th.progress': '진행',
    'train.samples': '학습 샘플', 'train.clear': '삭제', 'train.saved': '샘플 저장됨', 'train.burstStep': '{i}/5 — 부품을 조금씩 돌려 주세요…',
    'train.burstDone': '샘플 5장 저장됨', 'train.fileStep': '{i}/{n} 장…', 'train.filesDone': '샘플 {n}장 저장됨',

    'st.server': '서버: {s}', 'st.serverDown': '서버: 연결 안 됨', 'st.aiLoading': 'AI 로딩 중…',
    'st.aiReady': 'AI 준비됨 · 샘플 {n}개', 'st.aiNone': 'AI 없음 — 수동 모드',

    'err.modelNotLoaded': 'AI 모델이 아직 로드되지 않았습니다', 'err.image': '이미지를 읽을 수 없습니다',
    'err.REQUIRED': '"{field}" 항목은 필수입니다', 'err.TOO_LONG': '"{field}" 항목이 너무 깁니다', 'err.INVALID': '"{field}" 값이 올바르지 않습니다',
    'err.DUPLICATE_SKU': '품번 "{sku}"이(가) 이미 존재합니다', 'err.NOT_FOUND': '부품을 찾을 수 없습니다',
    'err.INSUFFICIENT_STOCK': '재고 부족: "{name}" 현재 재고 {balance} {unit}, 요청 {qty}',
    'err.VECTOR_MISMATCH': 'AI 샘플 형식이 맞지 않습니다', 'err.BAD_JSON': '잘못된 요청 형식입니다',
    'err.TOO_LARGE': '요청이 너무 큽니다', 'err.SERVER': '서버 오류',
    'field.sku': '품번', 'field.name': '품명', 'field.partId': '부품', 'field.type': '유형', 'field.qty': '수량',
    'field.initialQty': '초기 수량', 'field.minStock': '안전 재고', 'field.confidence': '신뢰도', 'field.vector': '샘플', 'field.labels': '번역 이름',
    'nav.admin': '관리자',
    'admin.title': 'ADMIN', 'admin.back': '← 현장 화면', 'admin.loginTitle': '관리자 로그인', 'admin.password': '비밀번호',
    'admin.login': '로그인', 'admin.logout': '로그아웃', 'admin.partsTitle': '부품 및 재고 관리', 'admin.newPart': '+ 새 부품',
    'admin.showArchived': '보관된 부품 표시', 'admin.edit': '수정', 'admin.delete': '삭제', 'admin.restore': '복원',
    'admin.archivedTag': '보관됨', 'admin.adjust': '재고 조정', 'admin.adjustTitle': '재고 조정 — {name}',
    'admin.mode.in': '입고 (+)', 'admin.mode.out': '출고 (−)', 'admin.mode.count': '실사 (정확한 수량)',
    'admin.current': '현재 재고', 'admin.after': '조정 후 재고: {qty} {unit}', 'admin.reason': '사유 (선택)',
    'admin.save': '저장', 'admin.cancel': '취소', 'admin.editTitle': '부품 수정', 'admin.newTitle': '새 부품 등록',
    'admin.saved': '저장되었습니다', 'admin.deleteConfirm': '"{name}"을(를) 삭제할까요?\n입출고 이력이 있으면 삭제 대신 보관 처리됩니다.',
    'admin.deleted': '"{name}" 삭제됨', 'admin.archived': '"{name}" — 입출고 이력이 있어 보관 처리됨',
    'admin.restored': '"{name}" 복원됨', 'admin.adjusted': '{name}: 재고 {qty} {unit}', 'admin.kpiArchived': '보관됨',
    'admin.quickMinus': '1개 출고', 'admin.quickPlus': '1개 입고', 'admin.empty': '부품이 없습니다',
    'ph.reason': '파손, 실사, 반품…', 'th.actions': '관리',
    'err.UNAUTHORIZED': '관리자 로그인이 필요합니다', 'err.WRONG_PASSWORD': '비밀번호가 올바르지 않습니다',
    'err.TOO_MANY_ATTEMPTS': '시도 횟수 초과 — {minutes}분 후 다시 시도하세요', 'err.NO_CHANGE': '재고가 이미 같은 수량입니다',
    'auth.subtitle': '부품 창고 관리 시스템', 'auth.username': '아이디', 'auth.password': '비밀번호', 'auth.login': '로그인',
    'auth.logout': '로그아웃', 'auth.fillBoth': '아이디와 비밀번호를 입력하세요', 'auth.help': '계정이 없으면 관리자에게 문의하세요.',
    'auth.changePassword': '비밀번호 변경', 'auth.currentPassword': '현재 비밀번호', 'auth.newPassword': '새 비밀번호',
    'auth.repeatPassword': '새 비밀번호 확인', 'auth.passwordHint': '8자 이상. 변경하면 다른 기기에서는 로그아웃됩니다.',
    'auth.mismatch': '새 비밀번호가 일치하지 않습니다', 'auth.passwordChanged': '비밀번호가 변경되었습니다',
    'role.admin': '관리자', 'role.manager': '창고 관리자', 'role.operator': '작업자',
    'roleDesc.admin': '모든 기능 + 사용자 계정 관리',
    'roleDesc.manager': '부품 등록·수정·삭제, 재고 조정·실사, AI 샘플 삭제',
    'roleDesc.operator': '스캔, 입고·출고, AI 학습, 새 부품 등록',
    'admin.tabParts': '부품·재고', 'admin.tabUsers': '사용자',
    'users.title': '사용자 관리', 'users.new': '+ 사용자 추가', 'users.username': '아이디', 'users.name': '이름', 'users.role': '권한',
    'users.lastLogin': '최근 로그인', 'users.active': '활성', 'users.inactive': '비활성', 'users.you': '나',
    'users.activate': '활성화', 'users.deactivate': '비활성화', 'users.deactivateConfirm': '"{name}" 계정을 비활성화할까요?\n즉시 로그아웃되며 로그인할 수 없게 됩니다.',
    'users.activated': '"{name}" 활성화됨', 'users.deactivated': '"{name}" 비활성화됨',
    'users.newTitle': '사용자 추가', 'users.editTitle': '사용자 수정', 'users.resetPassword': '비밀번호 재설정 (선택)',
    'users.resetHint': '입력하면 비밀번호가 바뀌고 해당 사용자는 모든 기기에서 로그아웃됩니다.', 'users.rolesTitle': '권한 안내',
    'err.FORBIDDEN': '권한이 없습니다', 'err.INVALID_CREDENTIALS': '아이디 또는 비밀번호가 올바르지 않습니다',
    'err.USER_INACTIVE': '비활성화된 계정입니다. 관리자에게 문의하세요', 'err.USERNAME_TAKEN': '아이디 "{username}"은(는) 이미 사용 중입니다',
    'err.INVALID_USERNAME': '아이디: 영문 소문자·숫자·. _ - 3–32자', 'err.WEAK_PASSWORD': '비밀번호는 {min}자 이상이어야 합니다',
    'err.LAST_ADMIN': '활성 관리자가 최소 1명은 있어야 합니다', 'err.SELF_CHANGE': '자신의 권한이나 상태는 변경할 수 없습니다',
    'field.role': '권한', 'field.name': '이름', 'field.active': '상태',
    'quick.title': '빠른 등록', 'quick.hint': '이름만 입력해도 됩니다 · Enter로 추가 · 분류·단위는 유지됩니다',
    'quick.qty': '초기 수량', 'quick.sku': '품번', 'quick.skuAuto': '자동 생성', 'quick.add': '+ 추가',
    'quick.added': '"{name}" 추가됨 ({sku})', 'quick.bulk': '엑셀에서 여러 개', 'quick.detailed': '상세 등록',
    'bulk.title': '엑셀에서 여러 부품 추가', 'bulk.hint': '엑셀/구글 시트에서 행을 복사해 아래에 붙여넣으세요. 열 순서:',
    'bulk.import': '추가', 'bulk.importN': '{n}개 추가', 'bulk.progress': '{i}/{n} 추가 중…',
    'bulk.done': '{n}개 부품이 추가되었습니다', 'bulk.partial': '{ok}개 추가, {fail}개 실패:',
    'chip.all': '전체', 'chip.new': '신규', 'chip.low': '재고 부족', 'chip.archived': '보관됨',
    'chip.allCategories': '모든 분류', 'chip.noCategory': '미분류',
    'new.addedBy': '{name} 님이 추가', 'new.dot': '새 부품 {n}개',
    'signup.title': '회원가입', 'signup.link': '회원가입', 'signup.noAccount': '계정이 없으신가요?', 'signup.haveAccount': '이미 계정이 있으신가요?',
    'signup.submit': '가입하기', 'signup.usernameHint': '영문 소문자·숫자·. _ - (3–32자)',
    'signup.noteOpen': '가입하면 바로 작업자 권한으로 사용할 수 있습니다. 관리 권한은 관리자가 부여합니다.',
    'signup.noteApproval': '가입 후 관리자가 승인하면 사용할 수 있습니다.',
    'signup.pendingTitle': '가입 요청 완료', 'signup.pendingText': '관리자가 승인하면 로그인할 수 있습니다.',
    'users.pending': '승인 대기', 'users.approve': '승인', 'users.approved': '"{name}" 승인됨', 'users.pendingN': '승인 대기 {n}명',
    'err.PENDING_APPROVAL': '관리자 승인 대기 중입니다', 'err.SIGNUP_DISABLED': '회원가입이 비활성화되어 있습니다. 관리자에게 문의하세요',
    'train.newPart': '+ 새 부품', 'train.newTitle': '새 부품을 등록하고 바로 학습',
    'train.newHint': '목록에 없는 부품이면 이름만 입력하세요. 등록 후 바로 샘플을 촬영할 수 있습니다.',
    'train.newSave': '등록하고 학습 시작', 'train.newCreated': '"{name}" ({sku}) 등록됨 — 이제 카메라로 샘플을 촬영하세요',
    'brand.sub': '창고 부품 자동 분류',
    'flow.eyebrow': 'PROCESS · 부품 하나를 분류하는 과정',
    'flow.c1': '입', 'flow.t1': '입고', 'flow.d1': '부품을 작업대에 올립니다',
    'flow.c2': '촬', 'flow.t2': '촬영', 'flow.d2': '카메라가 부품을 촬영합니다',
    'flow.c3': '인', 'flow.t3': '인식', 'flow.d3': 'AI가 부품의 종류를 판별합니다',
    'flow.c4': '분', 'flow.t4': '분류 · 등록', 'flow.d4': '확인 후 재고에 반영됩니다',
    'scan.eyebrow1': 'STEP 1 · CAPTURE', 'scan.eyebrow2': 'STEP 2 · AI RECOGNITION',
    'intake.eyebrow': 'HISTORY · AI 자동등록', 'intake.title': '오늘의 입출고 내역', 'intake.item': '품목명',
    'intake.total': '합계', 'intake.sum': '{n}건 · 입고 +{in} · 출고 −{out}',
    'intake.okIn': '입고가 정상적으로 등록되었습니다 — {name} {qty} {unit}', 'intake.okOut': '출고가 정상적으로 등록되었습니다 — {name} {qty} {unit}',
    'shot.discard': '✕ 다시 촬영', 'shot.discardHint': '이 사진을 삭제하고 다시 촬영합니다', 'shot.discarded': '사진을 삭제했습니다 — 다시 촬영하세요',
    'train.deleteSample': '이 샘플 삭제', 'train.sampleDeleted': '샘플 1장을 삭제했습니다',
  },

  uz: {
    'doc.title': 'PartFlow — ombor',
    'tab.scan': 'Skaner', 'tab.stock': 'Qoldiq', 'tab.history': 'Tarix', 'tab.catalog': 'Katalog', 'tab.train': "AI o'qitish",

    'scan.step1': 'Detalni suratga oling', 'scan.step2': 'AI taxmini va tasdiqlash',
    'cam.label': 'Kamera', 'cam.placeholder': "Kamerani yoqing — ro'yxat chiqadi", 'cam.off': 'Kamera yoqilmagan', 'cam.offNow': "Kamera o'chirilgan",
    'cam.on': 'Kamerani yoqish', 'cam.stop': "Kamerani o'chirish", 'cam.capture': 'Suratga olish', 'cam.upload': 'Rasm yuklash',
    'cam.unsupported': "Brauzer kamerani qo'llamaydi (HTTPS yoki localhost kerak)",
    'cam.failed': 'Kamera ochilmadi: {msg}', 'cam.none': 'Kamera topilmadi', 'cam.n': 'Kamera {n}',
    'cam.trainHint': 'Pastdagi [Kamerani yoqish] tugmasini bosing',

    'pred.empty': 'Surat olinganda AI taxmini shu yerda chiqadi.', 'pred.next': 'Keyingi detalni suratga oling.',
    'pred.notReady': "AI tayyor emas — detalni ro'yxatdan qo'lda tanlang.",
    'pred.untrained': "AI hali o'qitilmagan.", 'pred.untrainedHint': "Detalni qo'lda tanlang — tasdiqlangach rasm namuna bo'lib saqlanadi.",
    'pred.unknown': "Ishonchsiz: katalogda bo'lmagan detal bo'lishi mumkin", 'pred.imgAlt': 'surat',

    'np.title': 'Yangi detal katalogga', 'np.cancel': 'bekor qilish', 'np.save': "Katalogga qo'shish va tanlash", 'np.open': "+ Katalogda yo'q detal",
    'np.added': '"{name}" katalogga qo\'shildi — miqdorni kiriting va tasdiqlang',

    'f.part': 'Detal', 'f.sku': 'Artikul (SKU)', 'f.unit': "O'lchov", 'f.name': 'Nomi', 'f.category': 'Kategoriya', 'f.minStock': 'Min. qoldiq',
    'f.qty': 'Miqdor', 'f.operator': 'Operator', 'f.note': 'Izoh',
    'f.nameEn': 'Nomi (inglizcha)', 'f.nameKo': 'Nomi (koreyscha)', 'ph.nameKo': '후륜 브레이크 패드',
    'ph.sku': 'BRK-PAD-R', 'ph.unit': 'pcs', 'ph.name': 'Rear Brake Pad', 'ph.category': 'Brake System', 'ph.operator': 'Ism', 'ph.note': 'Hujjat raqami, yetkazuvchi…',
    'mv.in': 'Kirim', 'mv.out': 'Chiqim', 'mv.learn': "Tuzatilgan bo'lsa, rasmni AI namunasi sifatida saqlash", 'mv.confirm': 'Tasdiqlash',
    'mv.selectPart': '— detalni tanlang —', 'mv.choosePart': 'Detalni tanlang',
    'mv.done': '{type}: {name} {qty} {unit} → qoldiq {balance}', 'mv.learned': ' · AI namunasi saqlandi',

    'stock.title': "Ombor qoldig'i", 'stock.search': 'Qidirish: nom, artikul, kategoriya',
    'stock.kinds': 'detal turi', 'stock.units': 'jami birlik', 'stock.low': 'kam qolgan',
    'stock.reorder': 'Buyurtma kerak', 'stock.ok': 'Yetarli', 'stock.notFound': 'Topilmadi',
    'th.sku': 'Artikul', 'th.name': 'Nomi', 'th.category': 'Kategoriya', 'th.qty': 'Qoldiq', 'th.min': 'Min', 'th.status': 'Holat', 'th.unit': "O'lchov",
    'th.samples': 'AI namuna', 'th.time': 'Vaqt', 'th.part': 'Detal', 'th.type': 'Tur', 'th.amount': 'Miqdor', 'th.balance': 'Qoldiq',
    'th.ai': 'AI taxmini', 'th.operator': 'Operator', 'th.note': 'Izoh', 'th.sampleCount': 'Namuna',

    'hist.title': 'Kirim-chiqim tarixi', 'hist.all': 'Barcha detallar', 'hist.empty': "Hali harakat yo'q",
    'hist.correct': "to'g'ri", 'hist.corrected': 'tuzatildi', 'hist.manual': "qo'lda",

    'cat.addTitle': "Yangi detal qo'shish", 'cat.add': "Qo'shish", 'cat.title': 'Katalog', 'cat.added': '"{name}" qo\'shildi',

    'train.title': "Detalni AIga o'rgatish",
    'train.desc': "Har bir detalni old, orqa, yon — turli burchaklardan 10 tacha suratga oling. Detal ramka ichida katta ko'rinsin va ish joyidagi haqiqiy yorug'likda olinsin — shunda aniqlik yuqori bo'ladi. Tayyor MobileNet belgilarni oladi, qayta o'qitish shart emas.",
    'train.which': 'Qaysi detal', 'train.one': 'Namuna olish', 'train.burst': '5 ta ketma-ket', 'train.files': 'Rasmlardan',
    'train.check': 'AIni tekshirish', 'train.checkResult': 'AI: {name} · {pct}', 'train.checkUnknown': "Noma'lum — ko'proq namuna kerak",
    'train.checkEmpty': "Hali namuna yo'q", 'train.progress': '{name}: {n}/{target} ta', 'train.progressDone': '{name}: {n} ta ✓ yetarli',
    'train.hintSpace': 'Space = namuna', 'train.tableHint': 'Qatorni bosing — shu detal tanlanadi.', 'train.clearConfirm': '"{name}" ning {n} ta namunasini o\'chiraymi?',
    'th.progress': 'Jarayon',
    'train.samples': 'Namunalar', 'train.clear': 'tozalash', 'train.saved': 'Namuna saqlandi', 'train.burstStep': '{i}/5 — detalni biroz aylantiring…',
    'train.burstDone': '5 ta namuna saqlandi', 'train.fileStep': '{i}/{n} rasm…', 'train.filesDone': '{n} ta namuna saqlandi',

    'st.server': 'Server: {s}', 'st.serverDown': 'Server: ulanmagan', 'st.aiLoading': 'AI yuklanmoqda…',
    'st.aiReady': 'AI tayyor · {n} namuna', 'st.aiNone': "AI yo'q — qo'lda rejim",

    'err.modelNotLoaded': 'AI model hali yuklanmagan', 'err.image': "Rasmni o'qib bo'lmadi",
    'err.REQUIRED': '"{field}" majburiy', 'err.TOO_LONG': '"{field}" juda uzun', 'err.INVALID': '"{field}" noto\'g\'ri',
    'err.DUPLICATE_SKU': '"{sku}" artikuli allaqachon mavjud', 'err.NOT_FOUND': 'Detal topilmadi',
    'err.INSUFFICIENT_STOCK': 'Omborda yetarli emas: "{name}" qoldig\'i {balance} {unit}, so\'ralgan {qty}',
    'err.VECTOR_MISMATCH': 'AI namuna formati mos emas', 'err.BAD_JSON': "JSON noto'g'ri",
    'err.TOO_LARGE': "So'rov hajmi juda katta", 'err.SERVER': 'Server xatosi',
    'field.sku': 'Artikul', 'field.name': 'Nomi', 'field.partId': 'Detal', 'field.type': 'Tur', 'field.qty': 'Miqdor',
    'field.initialQty': "Boshlang'ich miqdor", 'field.minStock': 'Min. qoldiq', 'field.confidence': 'Ishonch', 'field.vector': 'Namuna', 'field.labels': 'Tarjima nomlar',
    'nav.admin': 'Admin',
    'admin.title': 'ADMIN', 'admin.back': '← Ishchi sahifa', 'admin.loginTitle': 'Admin kirishi', 'admin.password': 'Parol',
    'admin.login': 'Kirish', 'admin.logout': 'Chiqish', 'admin.partsTitle': 'Detallar va qoldiq boshqaruvi', 'admin.newPart': "+ Yangi detal",
    'admin.showArchived': "Arxivdagilarni ko'rsatish", 'admin.edit': 'Tahrirlash', 'admin.delete': "O'chirish", 'admin.restore': 'Tiklash',
    'admin.archivedTag': 'Arxivda', 'admin.adjust': "Qoldiqni o'zgartirish", 'admin.adjustTitle': "Qoldiqni o'zgartirish — {name}",
    'admin.mode.in': "Qo'shish (+)", 'admin.mode.out': 'Ayirish (−)', 'admin.mode.count': 'Sanoq (aniq miqdor)',
    'admin.current': 'Hozirgi qoldiq', 'admin.after': 'Keyin: {qty} {unit}', 'admin.reason': 'Sabab (ixtiyoriy)',
    'admin.save': 'Saqlash', 'admin.cancel': 'Bekor qilish', 'admin.editTitle': 'Detalni tahrirlash', 'admin.newTitle': "Yangi detal qo'shish",
    'admin.saved': 'Saqlandi', 'admin.deleteConfirm': '"{name}" o\'chirilsinmi?\nKirim-chiqim tarixi bo\'lsa, o\'chirish o\'rniga arxivlanadi.',
    'admin.deleted': '"{name}" o\'chirildi', 'admin.archived': '"{name}" — tarixi bor, arxivlandi',
    'admin.restored': '"{name}" tiklandi', 'admin.adjusted': '{name}: qoldiq {qty} {unit}', 'admin.kpiArchived': 'arxivda',
    'admin.quickMinus': '1 ta ayirish', 'admin.quickPlus': "1 ta qo'shish", 'admin.empty': "Detallar yo'q",
    'ph.reason': 'Shikast, sanoq, qaytarish…', 'th.actions': 'Amallar',
    'err.UNAUTHORIZED': 'Admin sifatida kiring', 'err.WRONG_PASSWORD': "Parol noto'g'ri",
    'err.TOO_MANY_ATTEMPTS': "Juda ko'p urinish — {minutes} daqiqadan keyin qayta urinib ko'ring", 'err.NO_CHANGE': 'Qoldiq allaqachon shu miqdorda',
    'auth.subtitle': 'Ehtiyot qismlar ombori tizimi', 'auth.username': 'Login', 'auth.password': 'Parol', 'auth.login': 'Kirish',
    'auth.logout': 'Chiqish', 'auth.fillBoth': 'Login va parolni kiriting', 'auth.help': "Akkauntingiz bo'lmasa, adminga murojaat qiling.",
    'auth.changePassword': "Parolni almashtirish", 'auth.currentPassword': 'Joriy parol', 'auth.newPassword': 'Yangi parol',
    'auth.repeatPassword': 'Yangi parolni takrorlang', 'auth.passwordHint': "Kamida 8 belgi. Almashtirilgach, boshqa qurilmalardan chiqib ketiladi.",
    'auth.mismatch': 'Yangi parollar mos emas', 'auth.passwordChanged': 'Parol almashtirildi',
    'role.admin': 'Admin', 'role.manager': 'Ombor boshlig\'i', 'role.operator': 'Operator',
    'roleDesc.admin': "Barcha imkoniyatlar + foydalanuvchilarni boshqarish",
    'roleDesc.manager': "Detal qo'shish/tahrirlash/o'chirish, qoldiqni to'g'rilash va sanoq, AI namunalarni o'chirish",
    'roleDesc.operator': "Skaner, kirim/chiqim, AI o'qitish, yangi detal qo'shish",
    'admin.tabParts': 'Detallar va qoldiq', 'admin.tabUsers': 'Foydalanuvchilar',
    'users.title': 'Foydalanuvchilar', 'users.new': "+ Foydalanuvchi qo'shish", 'users.username': 'Login', 'users.name': 'Ism', 'users.role': 'Rol',
    'users.lastLogin': 'Oxirgi kirish', 'users.active': 'Faol', 'users.inactive': 'Bloklangan', 'users.you': 'siz',
    'users.activate': 'Faollashtirish', 'users.deactivate': 'Bloklash', 'users.deactivateConfirm': '"{name}" bloklansinmi?\nU darhol tizimdan chiqariladi va qayta kira olmaydi.',
    'users.activated': '"{name}" faollashtirildi', 'users.deactivated': '"{name}" bloklandi',
    'users.newTitle': "Yangi foydalanuvchi", 'users.editTitle': 'Foydalanuvchini tahrirlash', 'users.resetPassword': 'Yangi parol (ixtiyoriy)',
    'users.resetHint': "Kiritilsa — parol almashadi va foydalanuvchi barcha qurilmalardan chiqariladi.", 'users.rolesTitle': 'Rollar',
    'err.FORBIDDEN': "Bu amal uchun ruxsatingiz yo'q", 'err.INVALID_CREDENTIALS': "Login yoki parol noto'g'ri",
    'err.USER_INACTIVE': 'Akkaunt bloklangan. Adminga murojaat qiling', 'err.USERNAME_TAKEN': '"{username}" logini band',
    'err.INVALID_USERNAME': "Login: lotin kichik harflar, raqamlar, . _ - (3–32 belgi)", 'err.WEAK_PASSWORD': "Parol kamida {min} belgidan iborat bo'lsin",
    'err.LAST_ADMIN': "Kamida bitta faol admin qolishi kerak", 'err.SELF_CHANGE': "O'z rolingiz yoki holatingizni o'zgartira olmaysiz",
    'field.role': 'Rol', 'field.name': 'Ism', 'field.active': 'Holat',
    'quick.title': "Tezkor qo'shish", 'quick.hint': "Faqat nomi yetarli · Enter bilan qo'shiladi · kategoriya va birlik saqlanib qoladi",
    'quick.qty': 'Boshlang\'ich miqdor', 'quick.sku': 'Artikul', 'quick.skuAuto': 'avtomatik', 'quick.add': "+ Qo'shish",
    'quick.added': '"{name}" qo\'shildi ({sku})', 'quick.bulk': "Excel'dan ko'p", 'quick.detailed': "Batafsil qo'shish",
    'bulk.title': "Excel'dan ko'p detal qo'shish", 'bulk.hint': "Excel / Google Sheets'dan qatorlarni nusxalab, pastga qo'ying. Ustunlar tartibi:",
    'bulk.import': "Qo'shish", 'bulk.importN': "{n} ta qo'shish", 'bulk.progress': "{i}/{n} qo'shilmoqda…",
    'bulk.done': "{n} ta detal qo'shildi", 'bulk.partial': "{ok} ta qo'shildi, {fail} ta xato:",
    'chip.all': 'Barchasi', 'chip.new': 'Yangi', 'chip.low': 'Kam qolgan', 'chip.archived': 'Arxiv',
    'chip.allCategories': 'Barcha kategoriyalar', 'chip.noCategory': 'Kategoriyasiz',
    'new.addedBy': "{name} qo'shgan", 'new.dot': '{n} ta yangi detal',
    'signup.title': "Ro'yxatdan o'tish", 'signup.link': "Ro'yxatdan o'tish", 'signup.noAccount': "Akkauntingiz yo'qmi?", 'signup.haveAccount': 'Akkauntingiz bormi?',
    'signup.submit': "Ro'yxatdan o'tish", 'signup.usernameHint': "Lotin kichik harflar, raqamlar, . _ - (3–32 belgi)",
    'signup.noteOpen': "Ro'yxatdan o'tgach darhol operator sifatida ishlay olasiz. Boshqaruv huquqini admin beradi.",
    'signup.noteApproval': "Ro'yxatdan o'tgach, admin tasdiqlasa ishlata olasiz.",
    'signup.pendingTitle': "So'rov yuborildi", 'signup.pendingText': 'Admin tasdiqlagach, tizimga kira olasiz.',
    'users.pending': 'Tasdiq kutmoqda', 'users.approve': 'Tasdiqlash', 'users.approved': '"{name}" tasdiqlandi', 'users.pendingN': '{n} kishi tasdiq kutmoqda',
    'err.PENDING_APPROVAL': 'Akkaunt admin tasdig\'ini kutmoqda', 'err.SIGNUP_DISABLED': "Ro'yxatdan o'tish yopiq. Adminga murojaat qiling",
    'train.newPart': "+ Yangi detal", 'train.newTitle': "Yangi detal qo'shib, darhol o'qitish",
    'train.newHint': "Detal ro'yxatda bo'lmasa — nomini yozing. Qo'shilgach darhol namuna olishingiz mumkin.",
    'train.newSave': "Qo'shib, o'qitishni boshlash", 'train.newCreated': '"{name}" ({sku}) qo\'shildi — endi kamera bilan namuna oling',
    'brand.sub': 'Ombor detallarini avtomatik ajratish',
    'flow.eyebrow': 'JARAYON · bitta detalni ajratish',
    'flow.c1': 'K', 'flow.t1': 'Kirish', 'flow.d1': 'Detal ish stoliga qo\'yiladi',
    'flow.c2': 'S', 'flow.t2': 'Suratga olish', 'flow.d2': 'Kamera detalni suratga oladi',
    'flow.c3': 'T', 'flow.t3': 'Tanish', 'flow.d3': 'AI detal turini aniqlaydi',
    'flow.c4': 'A', 'flow.t4': 'Ajratish · yozish', 'flow.d4': 'Tasdiqlangach qoldiqqa yoziladi',
    'scan.eyebrow1': '1-QADAM · SURAT', 'scan.eyebrow2': '2-QADAM · AI TANISH',
    'intake.eyebrow': 'TARIX · AI avtomatik yozuv', 'intake.title': 'Bugungi kirim-chiqim', 'intake.item': 'Detal',
    'intake.total': 'Jami', 'intake.sum': '{n} ta · kirim +{in} · chiqim −{out}',
    'intake.okIn': 'Kirim muvaffaqiyatli yozildi — {name} {qty} {unit}', 'intake.okOut': 'Chiqim muvaffaqiyatli yozildi — {name} {qty} {unit}',
    'shot.discard': '✕ Qayta olish', 'shot.discardHint': "Bu rasmni o'chirib, qayta suratga olish", 'shot.discarded': "Rasm o'chirildi — qayta suratga oling",
    'train.deleteSample': "Bu namunani o'chirish", 'train.sampleDeleted': "1 ta namuna o'chirildi",
  },
};

const LOCALE = { ko: 'ko-KR', uz: 'uz-UZ' };
const DEFAULT_LANG = 'ko';

let lang = (() => {
  try { const l = localStorage.getItem('pf.lang'); if (l && dict[l]) return l; } catch {}
  return DEFAULT_LANG;
})();

export const getLang = () => lang;
export const locale = () => LOCALE[lang];

/** Tarjima: t('mv.done', { qty: 3 }). Kalit topilmasa — koreyscha, keyin kalitning o'zi. */
export function t(key, params = {}) {
  const s = dict[lang][key] ?? dict[DEFAULT_LANG][key] ?? key;
  return s.replace(/\{(\w+)\}/g, (_, k) => (params[k] ?? `{${k}}`));
}

/** Serverdan kelgan xatoni joriy tilga o'giradi (code + params). */
export function tError(err) {
  if (err?.code && dict[lang][`err.${err.code}`]) {
    const params = { ...(err.params || {}) };
    if (params.field) params.field = t(`field.${params.field}`);
    return t(`err.${err.code}`, params);
  }
  return err?.message || String(err);
}

/** data-i18n / data-i18n-ph atributli statik elementlarni tarjima qiladi. */
export function applyStatic(root = document) {
  document.documentElement.lang = lang;
  document.title = t('doc.title');
  root.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-ph]').forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
}

export function setLang(l) {
  if (!dict[l]) return;
  lang = l;
  try { localStorage.setItem('pf.lang', l); } catch {}
  applyStatic();
}

/** Detalning joriy tildagi nomi/kategoriyasi/birligi; tarjima bo'lmasa — asosiy (inglizcha) qiymat. */
export function partLabel(p) {
  const l = p?.labels?.[lang] ?? {};
  return { name: l.name || p?.name || '—', category: l.category || p?.category || '', unit: l.unit || p?.unit || '' };
}
