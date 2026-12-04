/// فاز ۱۰۰ موج ۴ (MOB-001) — مرکز آزمون اپ موبایل.
///
/// دو بخش: فهرست ابزارهای منتشرشده (GET /public/psych-tests — فقط
/// ابزارهای تأییدشدهٔ ناظر علمی) و «نتایج من» (GET /my/psych-results).
///
/// همان قواعد سند: نمره‌دهی و تفسیر کامل سمت سرور انجام می‌شود و امتیاز
/// گزینه‌ها هرگز به کلاینت نمی‌رسد؛ نتیجه فقط snapshot است.
library;

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../api/api_client.dart';
import '../models/models.dart';
import '../widgets/empty_state.dart';
import 'test_run_screen.dart';

class TestCenterScreen extends StatelessWidget {
  const TestCenterScreen({super.key, required this.onError});

  final void Function(Object error) onError;

  @override
  Widget build(BuildContext context) {
    return Directionality(
      textDirection: TextDirection.rtl,
      child: DefaultTabController(
        length: 2,
        child: Scaffold(
          appBar: AppBar(
            title: const Text('مرکز آزمون'),
            bottom: const TabBar(
              tabs: [
                Tab(text: 'آزمون‌ها', icon: Icon(Icons.assignment_outlined)),
                Tab(text: 'نتایج من', icon: Icon(Icons.fact_check_outlined)),
              ],
            ),
          ),
          body: TabBarView(
            children: [
              _TestsTab(onError: onError),
              _MyResultsTab(onError: onError),
            ],
          ),
        ),
      ),
    );
  }
}

// ---------------------------------------------------------------- آزمون‌ها

class _TestsTab extends StatefulWidget {
  const _TestsTab({required this.onError});

  final void Function(Object error) onError;

  @override
  State<_TestsTab> createState() => _TestsTabState();
}

class _TestsTabState extends State<_TestsTab> {
  late Future<List<PsychTestCard>> _future;

  @override
  void initState() {
    super.initState();
    _future = _load();
  }

  Future<List<PsychTestCard>> _load() async {
    final api = context.read<AuthController>().api;
    final data = await api.get('/public/psych-tests');
    return [
      if (data['items'] is List)
        for (final m in (data['items'] as List).whereType<Map<String, dynamic>>())
          PsychTestCard.fromMap(m),
    ];
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<List<PsychTestCard>>(
      future: _future,
      builder: (context, snap) {
        if (snap.connectionState != ConnectionState.done) {
          return const Center(child: CircularProgressIndicator());
        }
        if (snap.hasError) {
          return EmptyState(
            message: 'بارگذاری فهرست آزمون‌ها ناموفق بود',
            onRetry: () => setState(() => _future = _load()),
            isError: true,
          );
        }
        final items = snap.data ?? const <PsychTestCard>[];
        if (items.isEmpty) {
          return const EmptyState(message: 'هنوز آزمونی منتشر نشده است');
        }
        return RefreshIndicator(
          onRefresh: () async => setState(() => _future = _load()),
          child: ListView.separated(
            padding: const EdgeInsets.all(12),
            itemCount: items.length,
            separatorBuilder: (_, __) => const SizedBox(height: 4),
            itemBuilder: (context, i) {
              final t = items[i];
              return Card(
                child: ListTile(
                  leading: const Icon(Icons.assignment_outlined),
                  title: Text(t.title),
                  subtitle: Text(
                    [
                      if (t.topicName != null && t.topicName!.isNotEmpty) t.topicName!,
                      '${t.questionCount} سؤال',
                      if (t.estimatedMinutes > 0) '~${t.estimatedMinutes} دقیقه',
                    ].join(' — '),
                  ),
                  trailing: const Icon(Icons.chevron_left),
                  onTap: () async {
                    await Navigator.of(context).push(MaterialPageRoute(
                      builder: (_) => TestRunScreen(
                        slug: t.slug,
                        title: t.title,
                        onError: widget.onError,
                      ),
                    ));
                    // پس از بازگشت از اجرای آزمون، «نتایج من» تازه شود
                    if (mounted) setState(() => _future = _load());
                  },
                ),
              );
            },
          ),
        );
      },
    );
  }
}

// ---------------------------------------------------------------- نتایج من

class _MyResultsTab extends StatefulWidget {
  const _MyResultsTab({required this.onError});

  final void Function(Object error) onError;

  @override
  State<_MyResultsTab> createState() => _MyResultsTabState();
}

class _MyResultsTabState extends State<_MyResultsTab> {
  late Future<List<PsychAttemptResult>> _future;

  @override
  void initState() {
    super.initState();
    _future = _load();
  }

  Future<List<PsychAttemptResult>> _load() async {
    final api = context.read<AuthController>().api;
    final data = await api.get('/my/psych-results');
    return [
      if (data['items'] is List)
        for (final m in (data['items'] as List).whereType<Map<String, dynamic>>())
          PsychAttemptResult.fromMap(m),
    ];
  }

  String _statusLabel(String? status) {
    switch (status) {
      case 'approved':
        return 'تأیید متخصص';
      case 'returned':
        return 'برگشت‌شده';
      default:
        return 'در انتظار تأیید متخصص';
    }
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<List<PsychAttemptResult>>(
      future: _future,
      builder: (context, snap) {
        if (snap.connectionState != ConnectionState.done) {
          return const Center(child: CircularProgressIndicator());
        }
        if (snap.hasError) {
          return EmptyState(
            message: 'بارگذاری نتایج ناموفق بود',
            onRetry: () => setState(() => _future = _load()),
            isError: true,
          );
        }
        final items = snap.data ?? const <PsychAttemptResult>[];
        if (items.isEmpty) {
          return const EmptyState(message: 'هنوز نتیجه‌ای ثبت نشده است');
        }
        return RefreshIndicator(
          onRefresh: () async => setState(() => _future = _load()),
          child: ListView.separated(
            padding: const EdgeInsets.all(12),
            itemCount: items.length,
            separatorBuilder: (_, __) => const SizedBox(height: 4),
            itemBuilder: (context, i) {
              final a = items[i];
              final std = a.standardScore;
              return Card(
                child: ListTile(
                  leading: const Icon(Icons.fact_check_outlined),
                  title: Text(a.testTitle ?? 'آزمون'),
                  subtitle: Text(
                    [
                      'نمرهٔ کل: ${a.score}',
                      if (std != null) 'درصد معیار: ${std.round()}',
                      if (a.interpretationLabel != null) a.interpretationLabel!,
                      _statusLabel(a.specialistReviewStatus),
                      if (a.createdAt != null && a.createdAt!.length >= 10)
                        a.createdAt!.substring(0, 10),
                    ].join(' — '),
                  ),
                  isThreeLine: true,
                ),
              );
            },
          ),
        );
      },
    );
  }
}
