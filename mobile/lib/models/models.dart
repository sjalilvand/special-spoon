/// B17 فاز ۳۶ — مدل‌های سبک کلاینت موبایل.
///
/// فقط فیلدهای لازم برای نمایش؛ هیچ داده بالینی روی دستگاه نگه داشته
/// نمی‌شود و مدل‌ها فقط در حافظه نشست جاری زندگی می‌کنند.
library;

class MyProfile {
  const MyProfile({
    required this.displayName,
    required this.nationalId,
    required this.mobile,
    required this.unitTitle,
  });

  final String displayName;
  final String? nationalId;
  final String? mobile;
  final String? unitTitle;

  factory MyProfile.fromMap(Map<String, dynamic> m) {
    final first = (m['first_name'] ?? '') as String;
    final last = (m['last_name'] ?? '') as String;
    return MyProfile(
      displayName: ('$first $last').trim(),
      nationalId: m['national_id'] as String?,
      mobile: m['mobile'] as String?,
      unitTitle: m['unit_title'] as String?,
    );
  }
}

class MyAppointment {
  const MyAppointment({
    required this.id,
    required this.caseNumber,
    required this.scheduledAt,
    required this.status,
    required this.location,
  });

  final String id;
  final String caseNumber;
  final String scheduledAt;
  final String status;
  final String? location;

  factory MyAppointment.fromMap(Map<String, dynamic> m) => MyAppointment(
        id: m['id'] as String,
        caseNumber: (m['case_number'] ?? '') as String,
        scheduledAt: (m['scheduled_at'] ?? '') as String,
        status: (m['status'] ?? '') as String,
        location: m['location'] as String?,
      );
}

class AppNotification {
  const AppNotification({
    required this.id,
    required this.title,
    required this.body,
    required this.severity,
    required this.readAt,
    required this.createdAt,
  });

  final String id;
  final String title;
  final String? body;
  final String severity;
  final String? readAt;
  final String? createdAt;

  bool get isRead => readAt != null;

  factory AppNotification.fromMap(Map<String, dynamic> m) => AppNotification(
        id: m['id'] as String,
        title: (m['title'] ?? '') as String,
        body: m['body'] as String?,
        severity: (m['severity'] ?? 'info') as String,
        readAt: m['read_at'] as String?,
        createdAt: m['created_at'] as String?,
      );
}

class MyOrder {
  const MyOrder({
    required this.id,
    required this.orderNumber,
    required this.title,
    required this.payableAmount,
    required this.status,
  });

  final String id;
  final String orderNumber;
  final String title;
  final num payableAmount;
  final String status;

  factory MyOrder.fromMap(Map<String, dynamic> m) => MyOrder(
        id: m['id'] as String,
        orderNumber: (m['order_number'] ?? '') as String,
        title: (m['title'] ?? '') as String,
        payableAmount: (m['payable_amount'] ?? 0) as num,
        status: (m['status'] ?? '') as String,
      );
}

// ---------------- فاز ۱۰۰ موج ۴ (MOB-001) — مدل‌های نوبت/پرداخت/آزمون ----------------
// همان قواعد حریم خصوصی: مدل‌ها فقط در حافظهٔ نشست جاری زندگی می‌کنند و
// هیچ داده‌ای روی دیسک کش نمی‌شود.

/// خدمت فعال سایت (GET /public/services) — برای انتخاب خدمت در رزرو.
class PublicService {
  const PublicService({
    required this.id,
    required this.title,
    this.description,
    required this.durationMinutes,
    this.sessionType,
    this.priceAmount,
    this.priceCurrency,
  });

  final String id;
  final String title;
  final String? description;
  final int durationMinutes;
  final String? sessionType;
  final num? priceAmount;
  final String? priceCurrency;

  bool get hasPrice => priceAmount != null && (priceAmount! > 0);

  String get priceLabel {
    if (!hasPrice) return 'تعرفه ثبت نشده';
    return '${_formatAmount(priceAmount!)} ${priceCurrency ?? ''}'.trim();
  }

  factory PublicService.fromMap(Map<String, dynamic> m) => PublicService(
        id: (m['id'] ?? '') as String,
        title: (m['title'] ?? '') as String,
        description: m['description'] as String?,
        durationMinutes: (m['duration_minutes'] as num?)?.toInt() ?? 0,
        sessionType: m['session_type'] as String?,
        priceAmount: m['price_amount'] as num?,
        priceCurrency: m['price_currency'] as String?,
      );
}

/// مشاور قابل رزرو (GET /public/counselors) — فقط مشاوران با صلاحیت معتبر.
class PublicCounselor {
  const PublicCounselor({
    required this.id,
    required this.name,
    this.professionalTitle,
    this.specialty,
    this.provinceName,
    this.branchName,
    this.ratingAvg,
    required this.reviewCount,
  });

  final String id;
  final String name;
  final String? professionalTitle;
  final String? specialty;
  final String? provinceName;
  final String? branchName;
  final num? ratingAvg;
  final int reviewCount;

  factory PublicCounselor.fromMap(Map<String, dynamic> m) => PublicCounselor(
        id: (m['id'] ?? '') as String,
        name: (m['name'] ?? '') as String,
        professionalTitle: m['professional_title'] as String?,
        specialty: m['specialty'] as String?,
        provinceName: m['province_name'] as String?,
        branchName: m['branch_name'] as String?,
        ratingAvg: m['rating_avg'] as num?,
        reviewCount: (m['review_count'] as num?)?.toInt() ?? 0,
      );
}

/// یک اسلات آزاد روزانه ({start_at, label}).
class SlotItem {
  const SlotItem({required this.startAt, required this.label});

  final String startAt;
  final String label;

  factory SlotItem.fromMap(Map<String, dynamic> m) => SlotItem(
        startAt: (m['start_at'] ?? '') as String,
        label: (m['label'] ?? '') as String,
      );
}

/// یک روز با اسلات‌های آزاد (GET /public/booking/slots → days[]).
class SlotDay {
  const SlotDay({required this.date, required this.slots});

  final String date;
  final List<SlotItem> slots;

  factory SlotDay.fromMap(Map<String, dynamic> m) => SlotDay(
        date: (m['date'] ?? '') as String,
        slots: [
          if (m['slots'] is List)
            for (final s in (m['slots'] as List).whereType<Map<String, dynamic>>())
              SlotItem.fromMap(s),
        ],
      );
}

/// نگهداشت موقت اسلات (POST /public/booking-holds).
class BookingHold {
  const BookingHold({
    required this.holdToken,
    required this.expiresAt,
    required this.remainingSeconds,
    required this.counselorName,
    required this.startAt,
    required this.holdMinutes,
  });

  final String holdToken;
  final String expiresAt;
  final int remainingSeconds;
  final String counselorName;
  final String startAt;
  final int holdMinutes;

  factory BookingHold.fromMap(Map<String, dynamic> m) => BookingHold(
        holdToken: (m['hold_token'] ?? '') as String,
        expiresAt: (m['expires_at'] ?? '') as String,
        remainingSeconds: (m['remaining_seconds'] as num?)?.toInt() ?? 0,
        counselorName: (m['counselor']?['name'] ?? '') as String? ?? '',
        startAt: (m['start_at'] ?? '') as String,
        holdMinutes: (m['hold_minutes'] as num?)?.toInt() ?? 0,
      );
}

/// اطلاعات پرداخت رزرو آنلاین در پاسخ ثبت درخواست (فاز ۶۹ بک‌اند).
class PaymentInitInfo {
  const PaymentInitInfo({
    required this.redirectUrl,
    required this.authority,
    required this.gateway,
    required this.orderNumber,
    required this.amount,
    this.currency,
  });

  final String redirectUrl;
  final String authority;
  final String gateway;
  final String orderNumber;
  final num amount;
  final String? currency;

  factory PaymentInitInfo.fromMap(Map<String, dynamic> m) => PaymentInitInfo(
        redirectUrl: (m['redirect_url'] ?? '') as String,
        authority: (m['authority'] ?? '') as String,
        gateway: (m['gateway'] ?? '') as String,
        orderNumber: (m['order_number'] ?? '') as String,
        amount: (m['amount'] ?? 0) as num,
        currency: m['currency'] as String?,
      );
}

/// نتیجهٔ ثبت درخواست رزرو (POST /public/consultation-requests).
class BookingSubmitResult {
  const BookingSubmitResult({
    required this.requestId,
    this.payment,
    this.paymentError,
  });

  final String requestId;
  final PaymentInitInfo? payment;
  final String? paymentError;

  bool get hasPayment => payment != null;

  factory BookingSubmitResult.fromMap(Map<String, dynamic> m) =>
      BookingSubmitResult(
        requestId: (m['request_id'] ?? '') as String,
        payment: m['payment'] is Map<String, dynamic>
            ? PaymentInitInfo.fromMap(m['payment'] as Map<String, dynamic>)
            : null,
        paymentError: m['payment_error'] as String?,
      );
}

/// کارت آزمون منتشرشده (GET /public/psych-tests).
class PsychTestCard {
  const PsychTestCard({
    required this.slug,
    required this.title,
    this.description,
    this.topicName,
    required this.estimatedMinutes,
    this.accentColor,
    required this.questionCount,
  });

  final String slug;
  final String title;
  final String? description;
  final String? topicName;
  final int estimatedMinutes;
  final String? accentColor;
  final int questionCount;

  factory PsychTestCard.fromMap(Map<String, dynamic> m) => PsychTestCard(
        slug: (m['slug'] ?? '') as String,
        title: (m['title'] ?? '') as String,
        description: m['description'] as String?,
        topicName: m['topic_name'] as String?,
        estimatedMinutes: (m['estimated_minutes'] as num?)?.toInt() ?? 0,
        accentColor: m['accent_color'] as String?,
        questionCount: (m['question_count'] as num?)?.toInt() ?? 0,
      );
}

/// سؤال پرسش‌نامهٔ عمومی — امتیاز گزینه‌ها هرگز به کلاینت نمی‌آید.
class PsychQuestionItem {
  const PsychQuestionItem({
    required this.id,
    required this.prompt,
    required this.options,
    this.imageUrl,
  });

  final String id;
  final String prompt;
  final List<String> options;
  final String? imageUrl;

  factory PsychQuestionItem.fromMap(Map<String, dynamic> m) => PsychQuestionItem(
        id: (m['id'] ?? '') as String,
        prompt: (m['prompt'] ?? '') as String,
        options: [
          if (m['options'] is List)
            for (final o in (m['options'] as List).whereType<String>()) o,
        ],
        imageUrl: m['image_url'] as String?,
      );
}

/// پرسش‌نامهٔ کامل یک ابزار (GET /public/psych-tests/{slug}/paper).
class PsychPaper {
  const PsychPaper({
    required this.title,
    this.description,
    required this.estimatedMinutes,
    required this.questions,
  });

  final String title;
  final String? description;
  final int estimatedMinutes;
  final List<PsychQuestionItem> questions;

  factory PsychPaper.fromMap(Map<String, dynamic> m) {
    final t = m['test'];
    final tm = t is Map<String, dynamic> ? t : const <String, dynamic>{};
    return PsychPaper(
      title: (tm['title'] ?? '') as String,
      description: tm['description'] as String?,
      estimatedMinutes: (tm['estimated_minutes'] as num?)?.toInt() ?? 0,
      questions: [
        if (m['questions'] is List)
          for (final q in (m['questions'] as List).whereType<Map<String, dynamic>>())
            PsychQuestionItem.fromMap(q),
      ],
    );
  }
}

/// نتیجهٔ اجرای آزمون (POST attempts / GET /my/psych-results items).
class PsychAttemptResult {
  const PsychAttemptResult({
    required this.id,
    required this.score,
    this.rawScore,
    this.standardScore,
    this.interpretationLabel,
    this.interpretationGuidance,
    this.subscaleScores,
    this.subscaleMaxes,
    this.specialistReviewStatus,
    this.testTitle,
    this.createdAt,
  });

  final String id;
  final int score;
  final num? rawScore;
  final num? standardScore;
  final String? interpretationLabel;
  final String? interpretationGuidance;
  final Map<String, num>? subscaleScores;
  final Map<String, num>? subscaleMaxes;
  final String? specialistReviewStatus;
  final String? testTitle;
  final String? createdAt;

  factory PsychAttemptResult.fromMap(Map<String, dynamic> m) => PsychAttemptResult(
        id: (m['id'] ?? '') as String,
        score: (m['score'] as num?)?.toInt() ?? 0,
        rawScore: m['raw_score'] as num?,
        standardScore: m['standard_score'] as num?,
        interpretationLabel: m['interpretation_label'] as String?,
        interpretationGuidance: m['interpretation_guidance'] as String?,
        subscaleScores: _numMap(m['subscale_scores']),
        subscaleMaxes: _numMap(m['subscale_maxes']),
        specialistReviewStatus: m['specialist_review_status'] as String?,
        testTitle: m['test_title'] as String?,
        createdAt: m['created_at'] as String?,
      );

  static Map<String, num>? _numMap(Object? raw) {
    if (raw is! Map) return null;
    final out = <String, num>{};
    for (final e in raw.entries) {
      final v = e.value;
      if (v is num) out['${e.key}'] = v;
    }
    return out.isEmpty ? null : out;
  }
}

String _formatAmount(num amount) {
  if (amount == amount.roundToDouble()) {
    return amount.toInt().toString().replaceAllMapped(
          RegExp(r'\B(?=(\d{3})+(?!\d))'),
          (m) => ',${m[0]}',
        );
  }
  return '$amount';
}
