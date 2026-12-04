/// B17 فاز ۳۶ — صفحه ورود اپ موبایل.
///
/// - ورود با نام کاربری/رمز (بند ۴.۲ سند)؛
/// - فاز ۱۰۰ موج ۴ (MOB-001): ورود با کد یک‌بارمصرف پیامکی (purpose=login)
///   برای حساب‌های متصل به موبایل — همان حسابی که رزرو آنلاین برایش ساخته
///   می‌شود و نوبت‌ها/سفارش‌ها/نتایج آزمون در آن جمع می‌شود.
/// - پیام خطای فارسی سرور عیناً نمایش داده می‌شود.
library;

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../api/api_client.dart';
import '../state/auth_controller.dart';

enum _LoginMode { password, otp }

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _formKey = GlobalKey<FormState>();
  final _usernameCtrl = TextEditingController();
  final _passwordCtrl = TextEditingController();
  final _mobileCtrl = TextEditingController();
  final _codeCtrl = TextEditingController();
  _LoginMode _mode = _LoginMode.password;
  bool _obscure = true;
  bool _loading = false;
  bool _otpSent = false;
  String? _devNotice;

  @override
  void dispose() {
    _usernameCtrl.dispose();
    _passwordCtrl.dispose();
    _mobileCtrl.dispose();
    _codeCtrl.dispose();
    super.dispose();
  }

  bool get _isMobileValid {
    final v = _mobileCtrl.text.trim();
    return RegExp(r'^09\d{9}$').hasMatch(v);
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate() || _loading) return;
    setState(() => _loading = true);
    final auth = context.read<AuthController>();
    try {
      if (_mode == _LoginMode.password) {
        await auth.login(_usernameCtrl.text.trim(), _passwordCtrl.text);
      } else {
        await auth.loginWithOtp(_mobileCtrl.text.trim(), _codeCtrl.text.trim());
      }
    } on AuthException catch (e) {
      _showError(e.toString());
    } on ApiException catch (e) {
      _showError(e.toString());
    } catch (_) {
      _showError('ارتباط با سرور برقرار نشد؛ اتصال خود را بررسی کنید');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _sendOtp() async {
    if (!_isMobileValid || _loading) return;
    setState(() => _loading = true);
    final auth = context.read<AuthController>();
    try {
      final data = await auth.requestOtpLogin(_mobileCtrl.text.trim());
      final dev = data['dev_code'];
      setState(() {
        _otpSent = true;
        _devNotice = dev is String && dev.isNotEmpty
            ? '${data['dev_notice'] ?? 'حالت توسعه'} — کد: $dev'
            : null;
        _codeCtrl.clear();
      });
    } on ApiException catch (e) {
      _showError(e.toString());
    } catch (_) {
      _showError('ارتباط با سرور برقرار نشد؛ اتصال خود را بررسی کنید');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _showError(String message) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text(message), backgroundColor: Colors.red.shade700),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Directionality(
      textDirection: TextDirection.rtl,
      child: Scaffold(
        body: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(24),
              child: Form(
                key: _formKey,
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Icon(
                      Icons.psychology_alt_outlined,
                      size: 64,
                      color: Theme.of(context).colorScheme.primary,
                    ),
                    const SizedBox(height: 8),
                    const Text(
                      'Rosepsy',
                      textAlign: TextAlign.center,
                      style: TextStyle(fontSize: 28, fontWeight: FontWeight.w800),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      'سامانه مشاوره روان‌شناسی — ورود کاربران',
                      textAlign: TextAlign.center,
                      style: Theme.of(context).textTheme.bodySmall,
                    ),
                    const SizedBox(height: 16),
                    SegmentedButton<_LoginMode>(
                      segments: const [
                        ButtonSegment(
                          value: _LoginMode.password,
                          icon: Icon(Icons.lock_outline),
                          label: Text('رمز عبور'),
                        ),
                        ButtonSegment(
                          value: _LoginMode.otp,
                          icon: Icon(Icons.sms_outlined),
                          label: Text('کد پیامکی'),
                        ),
                      ],
                      selected: {_mode},
                      onSelectionChanged: (s) => setState(() {
                        _mode = s.first;
                        _otpSent = false;
                        _devNotice = null;
                      }),
                    ),
                    const SizedBox(height: 20),
                    if (_mode == _LoginMode.password) ..._passwordFields()
                    else ..._otpFields(),
                    const SizedBox(height: 24),
                    FilledButton(
                      onPressed: _loading
                          ? null
                          : (_mode == _LoginMode.password || _otpSent
                              ? _submit
                              : null),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(vertical: 12),
                        child: _loading
                            ? const SizedBox(
                                width: 20,
                                height: 20,
                                child: CircularProgressIndicator(strokeWidth: 2),
                              )
                            : Text(_mode == _LoginMode.password
                                ? 'ورود'
                                : 'تأیید کد و ورود'),
                      ),
                    ),
                    if (_mode == _LoginMode.otp && !_otpSent)
                      Padding(
                        padding: const EdgeInsets.only(top: 8),
                        child: OutlinedButton.icon(
                          onPressed: _loading ? null : _sendOtp,
                          icon: const Icon(Icons.sms_outlined),
                          label: const Text('دریافت کد'),
                        ),
                      ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  List<Widget> _passwordFields() {
    return [
      TextFormField(
        controller: _usernameCtrl,
        decoration: const InputDecoration(
          labelText: 'نام کاربری',
          border: OutlineInputBorder(),
          prefixIcon: Icon(Icons.person_outline),
        ),
        validator: (v) =>
            (v == null || v.trim().isEmpty) ? 'نام کاربری را وارد کنید' : null,
      ),
      const SizedBox(height: 16),
      TextFormField(
        controller: _passwordCtrl,
        obscureText: _obscure,
        decoration: InputDecoration(
          labelText: 'رمز عبور',
          border: const OutlineInputBorder(),
          prefixIcon: const Icon(Icons.lock_outline),
          suffixIcon: IconButton(
            icon: Icon(_obscure ? Icons.visibility : Icons.visibility_off),
            onPressed: () => setState(() => _obscure = !_obscure),
          ),
        ),
        validator: (v) =>
            (v == null || v.isEmpty) ? 'رمز عبور را وارد کنید' : null,
        onFieldSubmitted: (_) => _submit(),
      ),
    ];
  }

  List<Widget> _otpFields() {
    return [
      TextFormField(
        controller: _mobileCtrl,
        keyboardType: TextInputType.phone,
        maxLength: 11,
        enabled: !_otpSent,
        decoration: const InputDecoration(
          labelText: 'شماره موبایل',
          hintText: '09121234567',
          counterText: '',
          border: OutlineInputBorder(),
          prefixIcon: Icon(Icons.phone_android_outlined),
        ),
        validator: (v) {
          final val = v?.trim() ?? '';
          if (val.isEmpty) return 'شماره موبایل را وارد کنید';
          if (!RegExp(r'^09\d{9}$').hasMatch(val)) {
            return 'شماره معتبر نیست (نمونه: 09121234567)';
          }
          return null;
        },
      ),
      if (_otpSent) ...[
        if (_devNotice != null) ...[
          const SizedBox(height: 12),
          Material(
            color: Theme.of(context).colorScheme.tertiaryContainer,
            borderRadius: BorderRadius.circular(8),
            child: Padding(
              padding: const EdgeInsets.all(10),
              child: Text(_devNotice!, style: Theme.of(context).textTheme.bodySmall),
            ),
          ),
        ],
        const SizedBox(height: 16),
        TextFormField(
          controller: _codeCtrl,
          keyboardType: TextInputType.number,
          maxLength: 8,
          decoration: const InputDecoration(
            labelText: 'کد پیامک‌شده',
            counterText: '',
            border: OutlineInputBorder(),
            prefixIcon: Icon(Icons.pin_outlined),
          ),
          validator: (v) =>
              (v == null || v.trim().length < 4) ? 'کد را وارد کنید' : null,
          onFieldSubmitted: (_) => _submit(),
        ),
        const SizedBox(height: 8),
        TextButton(
          onPressed: _loading ? null : _sendOtp,
          child: const Text('ارسال دوباره کد'),
        ),
      ] else
        Padding(
          padding: const EdgeInsets.only(top: 8),
          child: Text(
            'کد یک‌بارمصرف به این شماره پیامک می‌شود؛ حساب باید از قبل با همین موبایل ثبت شده باشد.',
            style: Theme.of(context).textTheme.bodySmall,
          ),
        ),
    ];
  }
}
