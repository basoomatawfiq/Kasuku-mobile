import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

class KasukuConfig {
  static const String appName = 'KASUKU MOBILE';
  static const String bundleId = 'com.kasukumobile.app';
  static const String apiBaseUrl = String.fromEnvironment(
    'KASUKU_API_BASE_URL',
    defaultValue: 'https://api.kasukumobile.example',
  );
}

final routerProvider = Provider<GoRouter>((ref) {
  return GoRouter(
    initialLocation: '/',
    routes: [
      GoRoute(path: '/', builder: (_, __) => const KasukuShellScreen(initialIndex: 0)),
      GoRoute(path: '/movies', builder: (_, __) => const KasukuShellScreen(initialIndex: 1)),
      GoRoute(path: '/series', builder: (_, __) => const KasukuShellScreen(initialIndex: 2)),
      GoRoute(path: '/channels', builder: (_, __) => const KasukuShellScreen(initialIndex: 3)),
      GoRoute(path: '/live', builder: (_, __) => const KasukuShellScreen(initialIndex: 4)),
      GoRoute(path: '/my-list', builder: (_, __) => const KasukuShellScreen(initialIndex: 5)),
      GoRoute(path: '/subscriptions', builder: (_, __) => const KasukuShellScreen(initialIndex: 6)),
      GoRoute(path: '/profile', builder: (_, __) => const KasukuShellScreen(initialIndex: 7)),
    ],
  );
});

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const ProviderScope(child: KasukuMobileApp()));
}

class KasukuMobileApp extends ConsumerWidget {
  const KasukuMobileApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final router = ref.watch(routerProvider);
    return MaterialApp.router(
      title: KasukuConfig.appName,
      debugShowCheckedModeBanner: false,
      theme: ThemeData.dark(useMaterial3: true).copyWith(
        scaffoldBackgroundColor: const Color(0xFF09090B),
        colorScheme: const ColorScheme.dark(
          primary: Color(0xFFE5A024),
          surface: Color(0xFF14171F),
        ),
      ),
      routerConfig: router,
    );
  }
}

class KasukuShellScreen extends StatefulWidget {
  final int initialIndex;
  const KasukuShellScreen({super.key, required this.initialIndex});

  @override
  State<KasukuShellScreen> createState() => _KasukuShellScreenState();
}

class _KasukuShellScreenState extends State<KasukuShellScreen> {
  late int _index = widget.initialIndex;

  static const _sections = [
    'Home',
    'Movies',
    'TV Series',
    'YouTube Channels',
    'Live Streaming',
    'My List',
    'Subscriptions',
    'Profile',
  ];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        backgroundColor: const Color(0xFF09090B),
        title: const Text(
          'KASUKU MOBILE',
          style: TextStyle(color: Color(0xFFE5A024), fontWeight: FontWeight.w700),
        ),
      ),
      body: Center(
        child: Text(
          '${_sections[_index]} · Connected to ${KasukuConfig.apiBaseUrl}',
          style: const TextStyle(color: Colors.white70),
        ),
      ),
      bottomNavigationBar: NavigationBar(
        backgroundColor: const Color(0xFF14171F),
        selectedIndex: _index > 4 ? 0 : _index,
        onDestinationSelected: (i) => setState(() => _index = i),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.home_outlined), label: 'Home'),
          NavigationDestination(icon: Icon(Icons.movie_outlined), label: 'Movies'),
          NavigationDestination(icon: Icon(Icons.tv_outlined), label: 'Series'),
          NavigationDestination(icon: Icon(Icons.play_circle_outline), label: 'Channels'),
          NavigationDestination(icon: Icon(Icons.sensors), label: 'Live'),
        ],
      ),
    );
  }
}
