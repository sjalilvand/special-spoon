/// فاز ۱۰۰ موج ۴ (MOB-001) — اجرای آزمون در اپ موبایل.
///
/// پرسش‌نامه از GET /public/psych-tests/{slug}/paper خوانده می‌شود؛
/// امتیاز گزینه‌ها به کلاینت نمی‌آید و کلاینت فقط «اندیس گزینهٔ انتخابی»
/// را به POST /public/psych-tests/{slug}/attempts می‌فرستد — نمره‌دهی،
/// تفسیر و گزارش تحلیلی کامل سمت سرور انجام می‌شود و snapshot برمی‌گردد.
///
/// پیوست تصویری سؤال‌ها (image_url) در این نسخه نمایش داده نمی‌شود؛
/// آزمون‌های تصویری باید از وب استفاده کنند (بدهی مستند در README).
library;

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../api/api_client.dart';
import '../models/models.dart';
import '../state/auth_controller.dart';
import '../widgets/empty_state.dart';

class TestRunScreen extends StatefulWidget {
  const TestRunScreen({
    super.key,
    required this.slug,
    required this.title,
    required this.onError,
  });

  final String slug;
  final String title;
  final void Function(Object error) onError;

  @override
  State<TestRunScreen> createState() => _TestRunScreenState();
}

class _TestRunScreenState extends State<TestRunScreen> {
  late Future<PsychPaper> _future;
  final List<int?> _answers = [];
  int _index = 0;
  PsychAttemptResult? _result;
  bool _submitting = false;
  static const String _disclaimer =
      'این نتیجه ابزار غربالگری است و جایگزین ارزیابی بالینی مشاور نیست';

  @override
  void initState() {
    super.initState();
    _future = _load();
  }

  Future<PsychPaper> _load() async {
    final api = context.read<AuthController>().api;
    final data = await api.get('/public/psych-tests/${widget.slug}/paper');
    final paper = PsychPaper.fromMap(data);
    _answers
      ..clear()
      ..addAll(List<int?>.filled(paper.questions.length, null, growable: false));
    return paper;
  }

  bool get _allAnswered => _answers.every((a) => a != null);

  Future<void> _submit() async {
    if (!_allAnswered || _submitting) return;
    setState(() => _submitting = true);
    try {
      final api = context.read<AuthController>().api;
      final data = await api.post('/public/psych-tests/${widget.slug}/attempts', body: {
        'answers': [for (final a in _answers) a ?? 0],
      });
      if (!mounted) return;
      final attempt = data['attempt'];
      setState(() => _result = attempt is Map<String, dynamic>
          ? PsychAttemptResult.fromMap(attempt)
          : null);
      if (_result == null && mounted) {
        widget.onError('پاسخ سرور فاقد نتیجه است');
      }
    } on ApiException catch (e) {
      widget.onError(e);
    } catch (_) {
      widget.onError('ارتباط با سرور برقرار نشد');
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Directionality(
      textDirection: TextDirection.rtl,
      child: Scaffold(
        appBar: AppBar(title: Text(widget.title)),
        body: FutureBuilder<PsychPaper>(
          future: _future,
          builder: (context, snap) {
            if (snap.connectionState != ConnectionState.done) {
              return const Center(child: CircularProgressIndicator());
            }
            if (snap.hasError) {
              return EmptyState(
                message: 'بارگذاری پرسش‌نامه ناموفق بود',
                onRetry: () {
                  setState(() {
                    _result = null;
                    _index = 0;
                    _future = _load();
                  });
                },
                isError: true,
              );
            }
            if (_result != null) return _resultView();
            return _runView(snap.data!);
          },
        ),
      ),
    );
  }

  // ---------------------------------------------------------------- اجرا

  Widget _runView(PsychPaper paper) {
    if (paper.questions.isEmpty) {
      return const EmptyState(message: 'این ابزار بدون سؤال است');
    }
    final q = paper.questions[_index];
    final answeredCount = _answers.where((a) => a != null).length;
    return Column(
      children: [
        LinearProgressIndicator(
          value: paper.questions.isEmpty ? 0 : answeredCount / paper.questions.length,
          minHeight: 4,
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 10, 16, 0),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                'سؤال ${_index + 1} از ${paper.questions.length}',
                style: Theme.of(context).textTheme.titleSmall,
              ),
              Text(
                'پاسخ‌داده: $answeredCount',
                style: Theme.of(context).textTheme.bodySmall,
              ),
            ],
          ),
        ),
        Expanded(
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Text(q.prompt, style: Theme.of(context).textTheme.titleMedium),
              const SizedBox(height: 14),
              for (var oi = 0; oi < q.options.length; oi++)
                RadioListTile<int>(
                  value: oi,
                  groupValue: _answers[_index],
                  title: Text(q.options[oi]),
                  onChanged: (v) => setState(() => _answers[_index] = v),
                ),
            ],
          ),
        ),
        SafeArea(
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: Row(
              children: [
                if (_index > 0)
                  OutlinedButton(
                    onPressed: () => setState(() => _index--),
                    child: const Text('قبلی'),
                  ),
                const Spacer(),
                if (_index < paper.questions.length - 1)
                  FilledButton(
                    onPressed: _answers[_index] == null
                        ? null
                        : () => setState(() => _index++),
                    child: const Text('بعدی'),
                  )
                else
                  FilledButton.icon(
                    onPressed: (_allAnswered && !_submitting) ? _submit : null,
                    icon: _submitting
                        ? const SizedBox(
                            width: 16,
                            height: 16,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          )
                        : const Icon(Icons.task_alt),
                    label: Text(_allAnswered
                        ? 'پایان و محاسبهٔ نتیجه'
                        : 'پاسخ همهٔ سؤال‌ها الزامی است'),
                  ),
              ],
            ),
          ),
        ),
      ],
    );
  }

  // ---------------------------------------------------------------- نتیجه

  Widget _resultView() {
    final r = _result!;
    final subs = r.subscaleScores;
    final maxes = r.subscaleMaxes;
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Card(
          color: Theme.of(context).colorScheme.primaryContainer,
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              children: [
                Text(r.interpretationLabel ?? 'نتیجه ثبت شد',
                    textAlign: TextAlign.center,
                    style: Theme.of(context).textTheme.titleLarge),
                const SizedBox(height: 8),
                Wrap(
                  alignment: WrapAlignment.center,
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    Chip(label: Text('نمرهٔ کل: ${r.score}')),
                    if (r.rawScore != null) Chip(label: Text('نمرهٔ خام: ${_num(r.rawScore!)}')),
                    if (r.standardScore != null)
                      Chip(label: Text('درصد معیار: ${r.standardScore!.round()}')),
                  ],
                ),
              ],
            ),
          ),
        ),
        if (r.interpretationGuidance != null &&
            r.interpretationGuidance!.trim().isNotEmpty) ...[
          const SizedBox(height: 12),
          Text('تفسیر و راهنما', style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: 6),
          Text(r.interpretationGuidance!),
        ],
        if (subs != null && subs.isNotEmpty) ...[
          const SizedBox(height: 12),
          Text('نمرهٔ زیرمقیاس‌ها', style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: 6),
          for (final e in subs.entries)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 3),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(e.key),
                  Text(maxes != null && maxes[e.key] != null
                      ? '${_num(e.value)} از ${_num(maxes[e.key]!)}'
                      : _num(e.value)),
                ],
              ),
            ),
        ],
        const SizedBox(height: 12),
        Text(
          _disclaimer,
          textAlign: TextAlign.center,
          style: Theme.of(context).textTheme.bodySmall,
        ),
        const SizedBox(height: 16),
        FilledButton.tonal(
          onPressed: () => Navigator.of(context).pop(),
          child: const Text('بازگشت به فهرست آزمون‌ها'),
        ),
      ],
    );
  }

  String _num(num v) =>
      v == v.roundToDouble() ? v.toInt().toString() : '$v';
}
