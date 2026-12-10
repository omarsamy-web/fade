import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/auth.dart';
import '../../core/i18n.dart';
import '../../core/phone.dart';
import '../../widgets/common.dart';

/// Only allow in-app relative destinations after sign-in (same rule as the web's safeNext).
String _safeNext(String? next) => next != null && next.startsWith('/') && !next.startsWith('//') ? next : '/profile';

void _leave(BuildContext context, String? next) {
  if (next == null && context.canPop()) {
    context.pop();
  } else {
    context.go(_safeNext(next));
  }
}

class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key, this.next});
  final String? next;
  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  bool _phoneMode = false;
  @override
  Widget build(BuildContext context) {
    final t = ref.watch(tProvider);
    return Scaffold(
      appBar: AppBar(title: Text(t('auth.loginTitle'))),
      body: ListView(padding: const EdgeInsets.all(20), children: [
        Text(t('brand'), textAlign: TextAlign.center, style: Theme.of(context).textTheme.displaySmall?.copyWith(fontWeight: FontWeight.w900, color: Theme.of(context).colorScheme.primary)),
        Text(t('tagline'), textAlign: TextAlign.center),
        const SizedBox(height: 24),
        SegmentedButton<bool>(
          segments: [ButtonSegment(value: false, label: Text(t('auth.email')), icon: const Icon(Icons.mail_outline)), ButtonSegment(value: true, label: Text(t('auth.code')), icon: const Icon(Icons.sms_outlined))],
          selected: {_phoneMode},
          onSelectionChanged: (s) => setState(() => _phoneMode = s.first),
        ),
        const SizedBox(height: 20),
        if (_phoneMode) _PhoneOtpForm(next: widget.next) else _EmailLoginForm(next: widget.next),
        const SizedBox(height: 16),
        if (!_phoneMode) TextButton(onPressed: () => context.push('/forgot'), child: Text(t('auth.forgot'))),
        TextButton(
          onPressed: () => context.pushReplacement('/register${widget.next != null ? '?next=${Uri.encodeComponent(widget.next!)}' : ''}'),
          child: Text('${t('auth.noAccount')} ${t('auth.registerTitle')}'),
        ),
      ]),
    );
  }
}

class _EmailLoginForm extends ConsumerStatefulWidget {
  const _EmailLoginForm({this.next});
  final String? next;
  @override
  ConsumerState<_EmailLoginForm> createState() => _EmailLoginFormState();
}

class _EmailLoginFormState extends ConsumerState<_EmailLoginForm> {
  final _form = GlobalKey<FormState>();
  final _email = TextEditingController();
  final _pass = TextEditingController();
  bool _busy = false;
  bool _obscure = true;
  String? _err;

  @override
  void dispose() {
    _email.dispose();
    _pass.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    final t = ref.read(tProvider);
    setState(() {
      _busy = true;
      _err = null;
    });
    try {
      await ref.read(authProvider.notifier).login(_email.text, _pass.text);
      if (mounted) _leave(context, widget.next);
    } catch (e) {
      setState(() => _err = errorText(e, t));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(tProvider);
    return Form(
      key: _form,
      child: AutofillGroup(
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          TextFormField(
            controller: _email,
            decoration: InputDecoration(labelText: t('auth.email')),
            keyboardType: TextInputType.emailAddress,
            autofillHints: const [AutofillHints.email],
            textDirection: TextDirection.ltr,
            validator: (v) => v != null && v.contains('@') ? null : t('app.required'),
          ),
          const SizedBox(height: 12),
          TextFormField(
            controller: _pass,
            decoration: InputDecoration(
              labelText: t('auth.password'),
              suffixIcon: IconButton(icon: Icon(_obscure ? Icons.visibility : Icons.visibility_off), onPressed: () => setState(() => _obscure = !_obscure)),
            ),
            obscureText: _obscure,
            autofillHints: const [AutofillHints.password],
            textDirection: TextDirection.ltr,
            validator: (v) => v == null || v.isEmpty ? t('app.required') : null,
            onFieldSubmitted: (_) => _submit(),
          ),
          if (_err != null) Padding(padding: const EdgeInsets.only(top: 12), child: Text(_err!, style: TextStyle(color: Theme.of(context).colorScheme.error))),
          const SizedBox(height: 16),
          FilledButton(onPressed: _busy ? null : _submit, child: _busy ? const _Spinner() : Text(t('auth.submit'))),
        ]),
      ),
    );
  }
}

class _PhoneOtpForm extends ConsumerStatefulWidget {
  const _PhoneOtpForm({this.next});
  final String? next;
  @override
  ConsumerState<_PhoneOtpForm> createState() => _PhoneOtpFormState();
}

class _PhoneOtpFormState extends ConsumerState<_PhoneOtpForm> {
  final _phone = TextEditingController();
  final _code = TextEditingController();
  final _name = TextEditingController();
  bool _sent = false, _busy = false;
  String? _err, _info;

  @override
  void dispose() {
    _phone.dispose();
    _code.dispose();
    _name.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final t = ref.read(tProvider);
    if (!isEgyptPhone(_phone.text)) {
      setState(() => _err = t('auth.invalidPhone'));
      return;
    }
    setState(() {
      _busy = true;
      _err = null;
      _info = null;
    });
    final auth = ref.read(authProvider.notifier);
    try {
      if (!_sent) {
        await auth.requestOtp(_phone.text);
        setState(() {
          _sent = true;
          _info = t('auth.codeSent');
        });
      } else {
        await auth.verifyOtp(_phone.text, _code.text, _name.text);
        if (mounted) _leave(context, widget.next);
      }
    } catch (e) {
      setState(() => _err = errorText(e, t));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(tProvider);
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      TextField(controller: _phone, decoration: InputDecoration(labelText: t('auth.phone'), hintText: '01XXXXXXXXX'), keyboardType: TextInputType.phone, textDirection: TextDirection.ltr, enabled: !_sent),
      if (_sent) ...[
        const SizedBox(height: 12),
        TextField(controller: _code, decoration: InputDecoration(labelText: t('auth.code')), keyboardType: TextInputType.number, maxLength: 6, autofillHints: const [AutofillHints.oneTimeCode], textDirection: TextDirection.ltr),
        TextField(controller: _name, decoration: InputDecoration(labelText: t('auth.name'))),
      ],
      if (_info != null) Padding(padding: const EdgeInsets.only(top: 12), child: Text(_info!, style: const TextStyle(color: Colors.green))),
      if (_err != null) Padding(padding: const EdgeInsets.only(top: 12), child: Text(_err!, style: TextStyle(color: Theme.of(context).colorScheme.error))),
      const SizedBox(height: 16),
      FilledButton(onPressed: _busy ? null : _submit, child: _busy ? const _Spinner() : Text(_sent ? t('auth.verify') : t('auth.sendCode'))),
      if (_sent) TextButton(onPressed: () => setState(() => _sent = false), child: Text(t('book.back'))),
    ]);
  }
}

class RegisterScreen extends ConsumerStatefulWidget {
  const RegisterScreen({super.key, this.owner = false, this.next});
  final bool owner;
  final String? next;
  @override
  ConsumerState<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends ConsumerState<RegisterScreen> {
  final _form = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _phone = TextEditingController();
  final _pass = TextEditingController();
  late bool _owner = widget.owner;
  bool _busy = false;
  String? _err;

  @override
  void dispose() {
    for (final c in [_name, _email, _phone, _pass]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    final t = ref.read(tProvider);
    setState(() {
      _busy = true;
      _err = null;
    });
    try {
      await ref.read(authProvider.notifier).register(name: _name.text, email: _email.text, password: _pass.text, phone: _phone.text, owner: _owner);
      if (!mounted) return;
      if (_owner) {
        context.go('/dashboard');
      } else {
        _leave(context, widget.next);
      }
    } catch (e) {
      setState(() => _err = errorText(e, t));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(tProvider);
    return Scaffold(
      appBar: AppBar(title: Text(t('auth.registerTitle'))),
      body: Form(
        key: _form,
        child: ListView(padding: const EdgeInsets.all(20), children: [
          TextFormField(controller: _name, decoration: InputDecoration(labelText: t('auth.name')), autofillHints: const [AutofillHints.name], validator: (v) => (v ?? '').trim().length >= 2 ? null : t('app.required')),
          const SizedBox(height: 12),
          TextFormField(controller: _email, decoration: InputDecoration(labelText: t('auth.email')), keyboardType: TextInputType.emailAddress, textDirection: TextDirection.ltr, validator: (v) => (v ?? '').contains('@') ? null : t('app.required')),
          const SizedBox(height: 12),
          TextFormField(
            controller: _phone,
            decoration: InputDecoration(labelText: t('auth.phone')),
            keyboardType: TextInputType.phone,
            textDirection: TextDirection.ltr,
            validator: (v) => (v ?? '').trim().isEmpty || isEgyptPhone(v!) ? null : t('auth.invalidPhone'),
          ),
          const SizedBox(height: 12),
          TextFormField(controller: _pass, decoration: InputDecoration(labelText: t('auth.password'), helperText: '8+'), obscureText: true, textDirection: TextDirection.ltr, validator: (v) => (v ?? '').length >= 8 ? null : '8+'),
          CheckboxListTile(contentPadding: EdgeInsets.zero, value: _owner, onChanged: (v) => setState(() => _owner = v ?? false), title: Text(t('auth.iAmOwner')), controlAffinity: ListTileControlAffinity.leading),
          if (_err != null) Padding(padding: const EdgeInsets.only(bottom: 12), child: Text(_err!, style: TextStyle(color: Theme.of(context).colorScheme.error))),
          FilledButton(onPressed: _busy ? null : _submit, child: _busy ? const _Spinner() : Text(t('auth.submit'))),
          TextButton(onPressed: () => context.pushReplacement('/login'), child: Text('${t('auth.haveAccount')} ${t('auth.loginTitle')}')),
        ]),
      ),
    );
  }
}

class ForgotScreen extends ConsumerStatefulWidget {
  const ForgotScreen({super.key});
  @override
  ConsumerState<ForgotScreen> createState() => _ForgotScreenState();
}

class _ForgotScreenState extends ConsumerState<ForgotScreen> {
  final _email = TextEditingController();
  bool _busy = false, _sent = false;

  @override
  void dispose() {
    _email.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(tProvider);
    return Scaffold(
      appBar: AppBar(title: Text(t('auth.forgot'))),
      body: ListView(padding: const EdgeInsets.all(20), children: [
        TextField(controller: _email, decoration: InputDecoration(labelText: t('auth.email')), keyboardType: TextInputType.emailAddress, textDirection: TextDirection.ltr),
        const SizedBox(height: 16),
        if (_sent) Padding(padding: const EdgeInsets.only(bottom: 16), child: Text(t('app.forgotSent'))),
        FilledButton(
          onPressed: _busy
              ? null
              : () async {
                  setState(() => _busy = true);
                  final ok = await runAction(context, ref, () => ref.read(authProvider.notifier).forgotPassword(_email.text));
                  if (mounted) {
                    setState(() {
                      _busy = false;
                      _sent = ok;
                    });
                  }
                },
          child: _busy ? const _Spinner() : Text(t('app.send')),
        ),
      ]),
    );
  }
}

class _Spinner extends StatelessWidget {
  const _Spinner();
  @override
  Widget build(BuildContext context) => const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2));
}
