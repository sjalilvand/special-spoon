/// فاز ۱۰۰ موج ۴ (MOB-001) — وضعیت پرداخت آنلاین رزرو.
///
/// پس از ثبت رزرو با پرداخت آنلاین، درگاه در مرورگر دستگاه باز می‌شود
/// (url_launcher) و این صفحه هر ۵ ثانیه وضعیت سفارش را با «سفارش‌های من»
/// (GET /orders — فیلتر مالک سمت سرور) تطبیق می‌دهد.
///
/// نکته: سفارش رزرو به حساب کاربری متصل به «شماره موبایل رزرو» تعلق
/// می‌گیرد؛ اگر کاربر با همان شماره (ورود پیامکی) وارد شده باشد، سفارش
/// همین‌جا و در تب «سفارش‌ها» دیده می‌شود؛ در غیر این صورت نتیجهٔ پرداخت
/// در مرورگر (صفحهٔ بازگشت از درگاه) نمایش داده می‌شود.
library;

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../models/models.dart';
import '../state/auth_controller.dart';

class PaymentStatusScreen extends StatefulWidget {
  const PaymentStatusScreen({
    super.key,
    required this.orderNumber,
    required this.amount,
    required this.redirectUrl,
    required this.requestId,
    this.currency,
  });

  final String orderNumber;
  final num amount;
  final String? currency;
  final String redirectUrl;
  final String requestId;

  @override
  State<PaymentStatusScreen> createState() => _PaymentStatusScreenState();
}

class _PaymentStatusScreenState extends State<PaymentStatusScreen> {
  Timer? _poll;
  int _checks = 0;
  String? _orderStatus;
  bool _launchError = false;

  @override
  void initState() {
    super.initState();
    _checkOnce();
    _poll = Timer.periodic(const Duration(seconds: 5), (_) => _checkOnce());
  }

  @override
  void dispose() {
    _poll?.cancel();
    super.dispose();
  }

  bool get _settled =>
      _orderStatus == 'paid' || _orderStatus == 'failed' || _orderStatus == 'cancelled';

  Future<void> _checkOnce() async {
    if (_settled) return;
    _checks++;
    if (_checks > 36) {
      _poll?.cancel();
      return;
    }
    if (!mounted) return;
    try {
      final api = context.read<AuthController>().api;
      final data = await api.get('/orders');
      final items = data['items'];
      if (items is! List) return;
      for (final m in items.whereType<Map<String, dynamic>>()) {
        if ((m['order_number'] ?? '') == widget.orderNumber) {
          final o = MyOrder.fromMap(m);
          if (!mounted) return;
          setState(() => _orderStatus = o.status);
          if (_settled) _poll?.cancel();
          return;
        }
      }
      // سفارش با این شماره در سفارش‌های این کاربر نیست — حساب دیگری مالک است
      if (!mounted) return;
      setState(() => _orderStatus ??= 'pending');
    } on AuthException {
      if (mounted) setState(() => _orderStatus = 'unauth');
      _poll?.cancel();
    } catch (_) {
      // خطای شبکه — پایش ادامه می‌یابد
    }
  }

  Future<void> _openGateway() async {
    try {
      final uri = Uri.parse(widget.redirectUrl);
      final ok = await launchUrl(uri, mode: LaunchMode.externalApplication);
      if (!ok) {
        setState(() => _launchError = true);
      }
    } catch (_) {
      setState(() => _launchError = true);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Directionality(
      textDirection: TextDirection.rtl,
      child: Scaffold(
        appBar: AppBar(title: const Text('پرداخت رزرو')),
        body: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Icon(
                  _statusIcon,
                  size: 56,
                  color: _statusColor,
                ),
                const SizedBox(height: 12),
                Text(
                  _statusTitle,
                  textAlign: TextAlign.center,
                  style: Theme.of(context).textTheme.titleLarge,
                ),
                const SizedBox(height: 4),
                Text(
                  _statusSubtitle,
                  textAlign: TextAlign.center,
                  style: Theme.of(context).textTheme.bodySmall,
                ),
                const SizedBox(height: 20),
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(14),
                    child: Column(
                      children: [
                        _kv('شماره سفارش', widget.orderNumber),
                        _kv('مبلغ',
                            '${_money(widget.amount)} ${widget.currency ?? ''}'.trim()),
                        _kv('شناسهٔ درخواست رزرو', widget.requestId),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 16),
                if (!_settled && _orderStatus != 'unauth')
                  FilledButton.icon(
                    onPressed: _openGateway,
                    icon: const Icon(Icons.open_in_new),
                    label: const Text('رفتن به درگاه پرداخت'),
                  ),
                if (!_settled && _orderStatus != 'unauth')
                  Padding(
                    padding: const EdgeInsets.only(top: 8),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        const SizedBox(
                          width: 14,
                          height: 14,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        ),
                        const SizedBox(width: 8),
                        Text('بررسی خودکار وضعیت هر ۵ ثانیه…',
                            style: Theme.of(context).textTheme.bodySmall),
                        TextButton(
                          onPressed: _checkOnce,
                          child: const Text('همین حالا بررسی کن'),
                        ),
                      ],
                    ),
                  ),
                if (_launchError)
                  Padding(
                    padding: const EdgeInsets.only(top: 8),
                    child: SelectableText(
                      widget.redirectUrl,
                      textAlign: TextAlign.center,
                      style: Theme.of(context).textTheme.bodySmall,
                    ),
                  ),
                if (_launchError)
                  Padding(
                    padding: const EdgeInsets.only(top: 4),
                    child: Text(
                      'باز شدن مرورگر ممکن نشد؛ لینک بالا را کپی و در مرورگر باز کنید.',
                      textAlign: TextAlign.center,
                      style: Theme.of(context).textTheme.bodySmall,
                    ),
                  ),
                const SizedBox(height: 16),
                Text(
                  'اگر پس از بازگشت از درگاه وضعیت به‌روز نشد، چند لحظه صبر کنید یا '
                  'از تب «سفارش‌ها» استفاده کنید (سفارش رزرو به حساب متصل به '
                  'شمارهٔ موبایل رزرو تعلق دارد).',
                  textAlign: TextAlign.center,
                  style: Theme.of(context).textTheme.bodySmall,
                ),
                const SizedBox(height: 12),
                TextButton(
                  onPressed: () => Navigator.of(context).popUntil((r) => r.isFirst),
                  child: const Text('بازگشت به خانه'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _kv(String k, String v) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(k, style: Theme.of(context).textTheme.bodySmall),
          Flexible(
            child: SelectableText(
              v,
              textAlign: TextAlign.right,
              style: Theme.of(context).textTheme.bodyMedium,
            ),
          ),
        ],
      ),
    );
  }

  IconData get _statusIcon {
    switch (_orderStatus) {
      case 'paid':
        return Icons.check_circle;
      case 'failed':
      case 'cancelled':
        return Icons.error_outline;
      case 'unauth':
        return Icons.lock_outline;
      default:
        return Icons.hourglass_top;
    }
  }

  Color get _statusColor {
    switch (_orderStatus) {
      case 'paid':
        return Colors.green.shade700;
      case 'failed':
      case 'cancelled':
        return Colors.red.shade700;
      default:
        return Theme.of(context).colorScheme.primary;
    }
  }

  String get _statusTitle {
    switch (_orderStatus) {
      case 'paid':
        return 'پرداخت با موفقیت انجام شد';
      case 'failed':
        return 'پرداخت ناموفق بود';
      case 'cancelled':
        return 'سفارش لغو شده است';
      case 'unauth':
        return 'برای پیگیری وضعیت وارد شوید';
      default:
        return 'در انتظار پرداخت';
    }
  }

  String get _statusSubtitle {
    switch (_orderStatus) {
      case 'paid':
        return 'نوبت شما قطعی شد؛ جزئیات در «نوبت‌های من» قابل مشاهده است';
      case 'failed':
        return 'در صورت کسر مبلغ، طی چند روز به‌صورت خودکار برگشت داده می‌شود';
      case 'cancelled':
        return 'برای رزرو جدید، جریان رزرو را از ابتدا طی کنید';
      case 'unauth':
        return 'سفارش رزرو به حساب متصل به شمارهٔ موبایل رزرو تعلق دارد';
      default:
        return 'پس از بازگشت از درگاه، وضعیت به‌صورت خودکار به‌روز می‌شود';
    }
  }

  String _money(num amount) {
    if (amount != amount.roundToDouble()) return '$amount';
    return amount.toInt().toString().replaceAllMapped(
          RegExp(r'\B(?=(\d{3})+(?!\d))'),
          (m) => ',${m[0]}',
        );
  }
}
