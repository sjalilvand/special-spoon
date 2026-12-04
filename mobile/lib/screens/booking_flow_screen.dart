/// فاز ۱۰۰ موج ۴ (MOB-001) — جریان کامل رزرو نوبت در اپ موبایل.
///
/// چهار گام: انتخاب خدمت → انتخاب مشاور → انتخاب اسلات (با نگهداشت موقت
/// سمت سرور) → فرم اطلاعات + تأیید موبایل با OTP → ثبت درخواست و در
/// صورت نیاز پرداخت آنلاین (فاز ۶۹ بک‌اند).
///
/// همهٔ endpointها همان مسیرهای عمومی سایت هستند؛ منطق اسلات و اعتبارسنجی
/// یکجا سمت سرور انجام می‌شود و اپ فقط چارچوب تعاملی است.
library;

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../api/api_client.dart';
import '../models/models.dart';
import '../state/auth_controller.dart';
import '../widgets/empty_state.dart';
import 'payment_status_screen.dart';

enum _BookingStep { service, counselor, slot, details }

const List<(_BookingStep, IconData)> _steps = [
  (_BookingStep.service, Icons.medical_services_outlined),
  (_BookingStep.counselor, Icons.person_search_outlined),
  (_BookingStep.slot, Icons.schedule_outlined),
  (_BookingStep.details, Icons.how_to_reg_outlined),
];

class BookingFlowScreen extends StatefulWidget {
  const BookingFlowScreen({super.key, required this.onError});

  final void Function(Object error) onError;

  @override
  State<BookingFlowScreen> createState() => _BookingFlowScreenState();
}

class _BookingFlowScreenState extends State<BookingFlowScreen> {
  _BookingStep _step = _BookingStep.service;

  // انتخاب‌های جاری
  PublicService? _service;
  PublicCounselor? _counselor;
  SlotItem? _slot;

  // نگهداشت اسلات
  BookingHold? _hold;
  Timer? _ticker;
  int _remaining = 0;

  // گام اطلاعات
  final _nameCtrl = TextEditingController();
  final _mobileCtrl = TextEditingController();
  final _codeCtrl = TextEditingController();
  bool _otpSent = false;
  bool _otpVerified = false;
  String? _verifyToken;
  String? _devNotice;
  bool _payOnline = false;
  bool _submitting = false;

  ApiClient get _api => context.read<AuthController>().api;

  bool get _payAvailable => _service?.hasPrice ?? false;

  bool get _mobileOk => RegExp(r'^09\d{9}$').hasMatch(_mobileCtrl.text.trim());

  @override
  void dispose() {
    _ticker?.cancel();
    _nameCtrl.dispose();
    _mobileCtrl.dispose();
    _codeCtrl.dispose();
    super.dispose();
  }

  // ---------------------------------------------------------------- گام‌گردی

  void _goTo(_BookingStep step) {
    setState(() {
      if (step.index < _BookingStep.details.index) {
        _releaseHoldQuietly();
        _otpSent = false;
        _otpVerified = false;
        _verifyToken = null;
        _devNotice = null;
      }
      if (step.index < _BookingStep.slot.index) {
        _slot = null;
        _hold = null;
      }
      if (step.index < _BookingStep.counselor.index) {
        _counselor = null;
      }
      _step = step;
    });
  }

  void _releaseHoldQuietly() {
    final token = _hold?.holdToken;
    _hold = null;
    _ticker?.cancel();
    if (token == null || token.isEmpty) return;
    // آزادسازی سمت سرور best-effort است؛ خطا نادیده گرفته می‌شود.
    _api.delete('/public/booking-holds/$token').catchError((_) {});
  }

  Future<void> _pickSlot(SlotItem slot) async {
    setState(() {
      _slot = slot;
      _hold = null;
    });
    try {
      final data = await _api.post('/public/booking-holds', body: {
        'counselor_id': _counselor!.id,
        'start_at': slot.startAt,
      });
      if (!mounted) return;
      final hold = BookingHold.fromMap(data);
      _ticker?.cancel();
      setState(() {
        _hold = hold;
        _remaining = hold.remainingSeconds;
      });
      _ticker = Timer.periodic(const Duration(seconds: 1), (t) {
        if (!mounted) return t.cancel();
        setState(() => _remaining = _remaining > 0 ? _remaining - 1 : 0);
      });
    } on ApiException catch (e) {
      widget.onError(e);
    } catch (_) {
      widget.onError('ارتباط با سرور برقرار نشد');
    }
  }

  // ---------------------------------------------------------------- OTP رزرو

  Future<void> _sendBookingOtp() async {
    setState(() => _submitting = true);
    try {
      final data = await _api.post('/auth/otp/request', body: {
        'mobile': _mobileCtrl.text.trim(),
        'purpose': 'booking',
      });
      if (!mounted) return;
      final dev = data['dev_code'];
      setState(() {
        _otpSent = true;
        _otpVerified = false;
        _verifyToken = null;
        _devNotice = dev is String && dev.isNotEmpty
            ? '${data['dev_notice'] ?? 'حالت توسعه'} — کد: $dev'
            : null;
      });
    } on ApiException catch (e) {
      widget.onError(e);
    } catch (_) {
      widget.onError('ارتباط با سرور برقرار نشد');
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  Future<void> _verifyBookingOtp() async {
    setState(() => _submitting = true);
    try {
      final data = await _api.post('/auth/otp/verify', body: {
        'mobile': _mobileCtrl.text.trim(),
        'code': _codeCtrl.text.trim(),
        'purpose': 'booking',
      });
      if (!mounted) return;
      final token = data['verify_token'];
      setState(() {
        _otpVerified = token is String && token.isNotEmpty;
        _verifyToken = _otpVerified ? token as String : null;
      });
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(_otpVerified
              ? 'شماره موبایل تأیید شد'
              : 'تأیید موبایل ناموفق بود؛ کد را دوباره بگیرید'),
        ),
      );
    } on ApiException catch (e) {
      widget.onError(e);
    } catch (_) {
      widget.onError('ارتباط با سرور برقرار نشد');
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  // ---------------------------------------------------------------- ثبت نهایی

  Future<void> _submit() async {
    if (_hold == null || _remaining <= 0) {
      widget.onError('زمان نگهداشت اسلات منقضی شده است؛ اسلات را دوباره انتخاب کنید');
      return;
    }
    if (!_otpVerified || _verifyToken == null) {
      widget.onError('ابتدا شماره موبایل را با کد پیامکی تأیید کنید');
      return;
    }
    if (_nameCtrl.text.trim().length < 3) {
      widget.onError('نام و نام خانوادگی را کامل وارد کنید');
      return;
    }
    setState(() => _submitting = true);
    try {
      final data = await _api.post('/public/consultation-requests', body: {
        'full_name': _nameCtrl.text.trim(),
        'mobile': _mobileCtrl.text.trim(),
        'topic': _service?.title ?? 'درخواست مشاوره از اپ',
        'counselor_id': _counselor!.id,
        'hold_token': _hold!.holdToken,
        'otp_token': _verifyToken!,
        if (_service != null) 'service_id': _service!.id,
        'pay_online': _payAvailable && _payOnline,
      });
      final result = BookingSubmitResult.fromMap(data);
      if (!mounted) return;
      _ticker?.cancel();
      if (result.hasPayment) {
        await Navigator.of(context).pushReplacement(MaterialPageRoute(
          builder: (_) => PaymentStatusScreen(
            orderNumber: result.payment!.orderNumber,
            amount: result.payment!.amount,
            currency: result.payment!.currency,
            redirectUrl: result.payment!.redirectUrl,
            requestId: result.requestId,
          ),
        ));
        return;
      }
      if (result.paymentError != null) {
        widget.onError(result.paymentError!);
      }
      await showDialog<void>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: const Text('رزرو ثبت شد'),
          content: Text(
            'درخواست شما با شناسهٔ ${result.requestId} ثبت شد؛ همکاران ما برای تأیید نهایی با شما تماس می‌گیرند.',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(ctx).pop(),
              child: const Text('باشه'),
            ),
          ],
        ),
      );
      if (mounted) Navigator.of(context).pop();
    } on ApiException catch (e) {
      widget.onError(e);
    } catch (_) {
      widget.onError('ارتباط با سرور برقرار نشد');
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  // ---------------------------------------------------------------- UI

  @override
  Widget build(BuildContext context) {
    return Directionality(
      textDirection: TextDirection.rtl,
      child: WillPopScope(
        onWillPop: () async {
          if (_step == _BookingStep.service) return true;
          _goTo(_BookingStep.values[_step.index - 1]);
          return false;
        },
        child: Scaffold(
          appBar: AppBar(title: const Text('رزرو نوبت')),
          body: Column(
            children: [
              _stepHeader(),
              const Divider(height: 1),
              Expanded(child: _stepBody()),
            ],
          ),
        ),
      ),
    );
  }

  Widget _stepHeader() {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      child: Row(
        children: [
          for (var i = 0; i < _steps.length; i++) ...[
            if (i > 0)
              Expanded(
                child: Container(
                  height: 2,
                  color: _steps[i].$1.index <= _step.index
                      ? Theme.of(context).colorScheme.primary
                      : Theme.of(context).colorScheme.outlineVariant,
                ),
              ),
            Icon(
              _steps[i].$2,
              size: 22,
              color: _steps[i].$1 == _step
                  ? Theme.of(context).colorScheme.primary
                  : Theme.of(context).colorScheme.outline,
            ),
          ],
        ],
      ),
    );
  }

  Widget _stepBody() {
    switch (_step) {
      case _BookingStep.service:
        return _ServiceStep(
          selected: _service,
          onSelect: (s) {
            setState(() {
              _service = s;
              _payOnline = false;
            });
            _goTo(_BookingStep.counselor);
          },
        );
      case _BookingStep.counselor:
        return _CounselorStep(
          selected: _counselor,
          onSelect: (c) {
            setState(() => _counselor = c);
            _goTo(_BookingStep.slot);
          },
        );
      case _BookingStep.slot:
        return _SlotStep(
          // کلید بر اساس مشاور — تغییر مشاور، وضعیت و اسلات‌های قبلی را ریست می‌کند
          key: ValueKey('slots-${_counselor!.id}'),
          counselor: _counselor!,
          selected: _slot,
          holdReady: _hold != null && _remaining > 0,
          onPick: _pickSlot,
          onNext: _hold != null && _remaining > 0
              ? () => setState(() => _step = _BookingStep.details)
              : null,
        );
      case _BookingStep.details:
        return _detailsStep();
    }
  }

  Widget _detailsStep() {
    final mm = (_remaining ~/ 60).toString().padLeft(2, '0');
    final ss = (_remaining % 60).toString().padLeft(2, '0');
    final canSendOtp = !_submitting &&
        _mobileOk &&
        _nameCtrl.text.trim().length >= 3 &&
        _hold != null &&
        _remaining > 0;
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Card(
          child: ListTile(
            leading: const Icon(Icons.schedule_outlined),
            title: Text('${_counselor!.name} — ${_slot!.label}'),
            subtitle: Text('نگهداشت اسلات: ${_remaining > 0 ? '$mm:$ss' : 'منقضی شده'}'),
            trailing: TextButton(
              onPressed: () => _goTo(_BookingStep.slot),
              child: const Text('تغییر'),
            ),
          ),
        ),
        const SizedBox(height: 12),
        TextField(
          controller: _nameCtrl,
          onChanged: (_) => setState(() {}),
          decoration: const InputDecoration(
            labelText: 'نام و نام خانوادگی',
            border: OutlineInputBorder(),
          ),
        ),
        const SizedBox(height: 12),
        TextField(
          controller: _mobileCtrl,
          keyboardType: TextInputType.phone,
          maxLength: 11,
          enabled: !_otpVerified,
          onChanged: (_) => setState(() {}),
          decoration: const InputDecoration(
            labelText: 'شماره موبایل (برای تأیید)',
            counterText: '',
            border: OutlineInputBorder(),
          ),
        ),
        const SizedBox(height: 12),
        if (!_otpSent)
          FilledButton.tonalIcon(
            onPressed: canSendOtp ? _sendBookingOtp : null,
            icon: const Icon(Icons.sms_outlined),
            label: const Text('دریافت کد تأیید'),
          )
        else if (!_otpVerified) ...[
          if (_devNotice != null)
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Text(_devNotice!, style: Theme.of(context).textTheme.bodySmall),
            ),
          Row(
            children: [
              Expanded(
                child: TextField(
                  controller: _codeCtrl,
                  keyboardType: TextInputType.number,
                  maxLength: 8,
                  decoration: const InputDecoration(
                    labelText: 'کد پیامک‌شده',
                    counterText: '',
                    border: OutlineInputBorder(),
                  ),
                ),
              ),
              const SizedBox(width: 8),
              FilledButton(
                onPressed: _submitting ? null : _verifyBookingOtp,
                child: const Text('تأیید'),
              ),
            ],
          ),
          TextButton(
            onPressed: _submitting ? null : _sendBookingOtp,
            child: const Text('ارسال دوباره کد'),
          ),
        ] else
          const ListTile(
            leading: Icon(Icons.check_circle, color: Colors.green),
            title: Text('شماره موبایل تأیید شد'),
            dense: true,
          ),
        if (_payAvailable) ...[
          const SizedBox(height: 8),
          SwitchListTile(
            value: _payOnline,
            onChanged: _otpVerified ? (v) => setState(() => _payOnline = v) : null,
            title: const Text('پرداخت آنلاین هزینهٔ رزرو'),
            subtitle: Text(
              '${_service!.priceLabel} — پس از ثبت، صفحهٔ درگاه در مرورگر باز می‌شود',
              style: Theme.of(context).textTheme.bodySmall,
            ),
          ),
        ],
        const SizedBox(height: 16),
        FilledButton(
          onPressed: (_submitting || !_otpVerified || _remaining <= 0) ? null : _submit,
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 12),
            child: _submitting
                ? const SizedBox(
                    width: 20,
                    height: 20,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : Text(_payAvailable && _payOnline ? 'ثبت و پرداخت' : 'ثبت درخواست رزرو'),
          ),
        ),
      ],
    );
  }
}

// ---------------------------------------------------------------- گام خدمت

class _ServiceStep extends StatefulWidget {
  const _ServiceStep({required this.selected, required this.onSelect});

  final PublicService? selected;
  final void Function(PublicService?) onSelect;

  @override
  State<_ServiceStep> createState() => _ServiceStepState();
}

class _ServiceStepState extends State<_ServiceStep> {
  late Future<List<PublicService>> _future;

  @override
  void initState() {
    super.initState();
    _future = _load();
  }

  Future<List<PublicService>> _load() async {
    final api = context.read<AuthController>().api;
    final data = await api.get('/public/services');
    return [
      if (data['items'] is List)
        for (final m in (data['items'] as List).whereType<Map<String, dynamic>>())
          PublicService.fromMap(m),
    ];
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<List<PublicService>>(
      future: _future,
      builder: (context, snap) {
        if (snap.connectionState != ConnectionState.done) {
          return const Center(child: CircularProgressIndicator());
        }
        if (snap.hasError) {
          return EmptyState(
            message: 'بارگذاری خدمات ناموفق بود',
            onRetry: () => setState(() => _future = _load()),
            isError: true,
          );
        }
        final items = snap.data ?? const <PublicService>[];
        return ListView(
          padding: const EdgeInsets.all(12),
          children: [
            Card(
              child: ListTile(
                leading: Icon(
                  widget.selected == null
                      ? Icons.check_circle
                      : Icons.radio_button_unchecked,
                  color: Theme.of(context).colorScheme.primary,
                ),
                title: const Text('بدون خدمت مشخص'),
                subtitle: const Text('درخواست عمومی مشاوره'),
                onTap: () => widget.onSelect(null),
              ),
            ),
            for (final s in items)
              Card(
                child: ListTile(
                  leading: Icon(
                    widget.selected?.id == s.id
                        ? Icons.check_circle
                        : Icons.radio_button_unchecked,
                    color: Theme.of(context).colorScheme.primary,
                  ),
                  title: Text(s.title),
                  subtitle: Text(
                    'مدت ${s.durationMinutes} دقیقه${s.hasPrice ? ' — ${s.priceLabel}' : ''}',
                  ),
                  onTap: () => widget.onSelect(s),
                ),
              ),
          ],
        );
      },
    );
  }
}

// ---------------------------------------------------------------- گام مشاور

class _CounselorStep extends StatefulWidget {
  const _CounselorStep({required this.selected, required this.onSelect});

  final PublicCounselor? selected;
  final void Function(PublicCounselor) onSelect;

  @override
  State<_CounselorStep> createState() => _CounselorStepState();
}

class _CounselorStepState extends State<_CounselorStep> {
  String _query = '';
  late Future<List<PublicCounselor>> _future;

  @override
  void initState() {
    super.initState();
    _future = _load();
  }

  Future<List<PublicCounselor>> _load() async {
    final api = context.read<AuthController>().api;
    final data = await api.get('/public/counselors');
    return [
      if (data['items'] is List)
        for (final m in (data['items'] as List).whereType<Map<String, dynamic>>())
          PublicCounselor.fromMap(m),
    ];
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(12, 10, 12, 4),
          child: TextField(
            decoration: const InputDecoration(
              prefixIcon: Icon(Icons.search),
              hintText: 'جستجوی نام/تخصص/استان',
              border: OutlineInputBorder(),
              isDense: true,
            ),
            onChanged: (v) => setState(() => _query = v.trim()),
          ),
        ),
        Expanded(
          child: FutureBuilder<List<PublicCounselor>>(
            future: _future,
            builder: (context, snap) {
              if (snap.connectionState != ConnectionState.done) {
                return const Center(child: CircularProgressIndicator());
              }
              if (snap.hasError) {
                return EmptyState(
                  message: 'بارگذاری مشاوران ناموفق بود',
                  onRetry: () => setState(() => _future = _load()),
                  isError: true,
                );
              }
              final all = snap.data ?? const <PublicCounselor>[];
              final q = _query.toLowerCase();
              final items = q.isEmpty
                  ? all
                  : all
                      .where((c) =>
                          c.name.toLowerCase().contains(q) ||
                          (c.specialty ?? '').contains(q) ||
                          (c.provinceName ?? '').contains(q))
                      .toList();
              if (items.isEmpty) {
                return const EmptyState(message: 'مشاوری یافت نشد');
              }
              return ListView.separated(
                padding: const EdgeInsets.all(12),
                itemCount: items.length,
                separatorBuilder: (_, __) => const SizedBox(height: 4),
                itemBuilder: (context, i) {
                  final c = items[i];
                  return Card(
                    child: ListTile(
                      leading: Icon(
                        widget.selected?.id == c.id
                            ? Icons.check_circle
                            : Icons.radio_button_unchecked,
                        color: Theme.of(context).colorScheme.primary,
                      ),
                      title: Text(c.name),
                      subtitle: Text(
                        [
                          if (c.specialty != null && c.specialty!.isNotEmpty) c.specialty!,
                          if (c.provinceName != null) c.provinceName!,
                        ].join(' — '),
                      ),
                      trailing: (c.ratingAvg != null)
                          ? Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                const Icon(Icons.star, size: 16, color: Colors.amber),
                                const SizedBox(width: 2),
                                Text('${c.ratingAvg} (${c.reviewCount})'),
                              ],
                            )
                          : null,
                      onTap: () => widget.onSelect(c),
                    ),
                  );
                },
              );
            },
          ),
        ),
      ],
    );
  }
}

// ---------------------------------------------------------------- گام اسلات

class _SlotStep extends StatefulWidget {
  const _SlotStep({
    super.key,
    required this.counselor,
    required this.selected,
    required this.holdReady,
    required this.onPick,
    required this.onNext,
  });

  final PublicCounselor counselor;
  final SlotItem? selected;
  final bool holdReady;
  final void Function(SlotItem) onPick;
  final VoidCallback? onNext;

  @override
  State<_SlotStep> createState() => _SlotStepState();
}

class _SlotStepState extends State<_SlotStep> {
  late Future<List<SlotDay>> _future;

  @override
  void initState() {
    super.initState();
    _future = _load();
  }

  Future<List<SlotDay>> _load() async {
    final api = context.read<AuthController>().api;
    final data = await api.getQuery(
      '/public/booking/slots',
      query: {'counselor_id': widget.counselor.id},
    );
    return [
      if (data['days'] is List)
        for (final m in (data['days'] as List).whereType<Map<String, dynamic>>())
          SlotDay.fromMap(m),
    ];
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<List<SlotDay>>(
      future: _future,
      builder: (context, snap) {
        if (snap.connectionState != ConnectionState.done) {
          return const Center(child: CircularProgressIndicator());
        }
        if (snap.hasError) {
          return EmptyState(
            message: 'بارگذاری اسلات‌ها ناموفق بود',
            onRetry: () => setState(() => _future = _load()),
            isError: true,
          );
        }
        final days = snap.data ?? const <SlotDay>[];
        if (days.isEmpty) {
          return const EmptyState(message: 'در روزهای قابل رزرو، اسلات آزادی ندارد');
        }
        return Column(
          children: [
            Padding(
              padding: const EdgeInsets.all(12),
              child: Align(
                alignment: Alignment.centerRight,
                child: Text('مشاور: ${widget.counselor.name}',
                    style: Theme.of(context).textTheme.titleSmall),
              ),
            ),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.symmetric(horizontal: 12),
                children: [
                  for (final d in days) ...[
                    Padding(
                      padding: const EdgeInsets.symmetric(vertical: 6),
                      child: Text(d.date, style: Theme.of(context).textTheme.titleSmall),
                    ),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        for (final s in d.slots)
                          ChoiceChip(
                            label: Text(s.label),
                            selected: widget.selected?.startAt == s.startAt,
                            onSelected: (_) => widget.onPick(s),
                          ),
                      ],
                    ),
                    const SizedBox(height: 8),
                  ],
                ],
              ),
            ),
            SafeArea(
              child: Padding(
                padding: const EdgeInsets.all(12),
                child: SizedBox(
                  width: double.infinity,
                  child: FilledButton(
                    onPressed: widget.onNext,
                    child: Text(widget.holdReady
                        ? 'ادامه (اسلات نگه داشته شد)'
                        : 'ابتدا یک زمان را انتخاب کنید'),
                  ),
                ),
              ),
            ),
          ],
        );
      },
    );
  }
}
