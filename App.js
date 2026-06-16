import React, { useState, useEffect } from 'react';
import { 
  StyleSheet, 
  Text, 
  View, 
  TextInput, 
  TouchableOpacity, 
  Image, 
  KeyboardAvoidingView, 
  Platform, 
  ScrollView, 
  StatusBar,
  Alert,
  ActivityIndicator
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';

// --- INTEGRACIÓN DE BIOMETRÍA ---
import * as LocalAuthentication from 'expo-local-authentication';

// Importamos la nueva pantalla externa
import Inicio from './Inicio'; 

// --- INTEGRACIÓN DEL BACKEND (FIREBASE NATIVO) ---
import { initializeApp, getApps, getApp } from 'firebase/app';
import { initializeAuth, getAuth, getReactNativePersistence, signInWithEmailAndPassword } from 'firebase/auth';
import AsyncStorage from '@react-native-async-storage/async-storage';

const firebaseConfig = {
    apiKey: "AIzaSyDN9mZ1n-OkC-Qz52eTCOy4yJH7M0U9zYI",
    authDomain: "nexus-pos-75593.firebaseapp.com",
    projectId: "nexus-pos-75593",
    storageBucket: "nexus-pos-75593.firebasestorage.app",
    messagingSenderId: "626840984883",
    appId: "1:626840984883:web:08d56544ee28bc8e637246",
    measurementId: "G-K1EQVJWJHG"
};

let app, auth;

if (!getApps().length) {
  app = initializeApp(firebaseConfig);
  auth = initializeAuth(app, {
    persistence: getReactNativePersistence(AsyncStorage)
  });
} else {
  app = getApp();
  auth = getAuth(app);
}

export default function App() {
  const [activeView, setActiveView] = useState('login');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  
  // Estado real-time para la latencia y tiempos de carga disimulados
  const [isLoading, setIsLoading] = useState(false);
  const [tasaBcv, setTasaBcv] = useState('Cargando...');

useEffect(() => {
    const fetchTasaBCV = async () => {
      try {
        const response = await fetch('https://scarping.nexusposgobal.com/api/tasas', {
          method: 'GET',
          headers: {
            'Accept': 'application/json',
            'Content-Type': 'application/json',
            'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1'
          }
        });
        
        if (!response.ok) throw new Error('Servidor no respondió');
        const data = await response.json();
        
        let rateValue = null;
        if (data.rates) {
          if (data.rates.USD) rateValue = data.rates.USD;
          else if (data.rates.dolar) rateValue = data.rates.dolar;
          else if (data.rates.DOLAR) rateValue = data.rates.DOLAR;
        }

        if (rateValue) {
          const rawValue = rateValue.toString().trim().replace(',', '.');
          const tasaFormateada = parseFloat(rawValue).toFixed(2);
          setTasaBcv(`Bs. ${tasaFormateada}`);
        } else {
          setTasaBcv('Bs. --');
        }
      } catch (error) {
        // CORRECCIÓN: Cambiamos console.error por console.log.
        // Así evitamos la pantalla roja gigante de Expo y permitimos que la app siga funcionando
        // mostrando "Sin conexión" de manera elegante en la barra inferior.
        console.log("Aviso: No se pudo cargar la tasa BCV (Bloqueo de red de iOS o sin internet).");
        setTasaBcv('Sin conexión');
      }
    };
    fetchTasaBCV();
  }, []);
  // --- LÓGICA DE INICIO DE SESIÓN MANUAL ---
  const handleLogin = async () => {
    if (!email.trim() || !password.trim()) {
      Alert.alert('Campos Incompletos', 'Por favor, introduce tu correo y contraseña.');
      return;
    }

    setIsLoading(true);

    try {
      await signInWithEmailAndPassword(auth, email.trim(), password.trim());
      
      // CASO ÉXITO: Guardamos un marcador permanente en el teléfono
      await AsyncStorage.setItem('dispositivo_vinculado', 'true');
      
      setEmail('');
      setPassword('');
      setActiveView('inicio'); 
    } catch (error) {
      let msg = 'Error al entrar: ' + error.message;
      if (error.code === 'auth/invalid-credential' || error.code === 'auth/wrong-password' || error.code === 'auth/user-not-found') {
          msg = 'Las credenciales ingresadas son incorrectas.';
      } else if (error.code === 'auth/network-request-failed') {
          msg = 'No tienes internet para conectarte a los servidores de autenticación.';
      }
      Alert.alert('Error de Autenticación', msg);
    } finally {
      setIsLoading(false);
    }
  };

  // --- LÓGICA DE INICIO DE SESIÓN BIOMÉTRICO (FLUJO NATIVO CORREGIDO) ---
  const handleBiometricAuth = async () => {
    try {
      // 1. ELIMINAMOS setIsLoading(true) para no interferir con la UI nativa de iOS.

      // 2. Validamos el marcador permanente en el disco del teléfono
      const isDeviceLinked = await AsyncStorage.getItem('dispositivo_vinculado');
      
      if (!isDeviceLinked) {
        return Alert.alert(
          'Registro Requerido', 
          'No hay ninguna sesión vinculada a este dispositivo. Por favor, inicia sesión con tu correo y contraseña la primera vez.'
        );
      }

      // 3. Verificamos soporte de hardware
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      if (!hasHardware) {
        return Alert.alert('Hardware no detectado', 'Tu dispositivo no cuenta con soporte biométrico.');
      }

      // 4. Verificamos que existan rostros/huellas en los ajustes del teléfono
      const isEnrolled = await LocalAuthentication.isEnrolledAsync();
      if (!isEnrolled) {
        return Alert.alert('Configuración Requerida', 'No tienes Face ID configurado en los ajustes de tu iPhone.');
      }

      // 5. Activamos el sensor nativo sin bloquear la pantalla por detrás
      const authResult = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Desbloquea Nexus POS',
        cancelLabel: 'Cancelar',
        disableDeviceFallback: true, 
      });

      // 6. Evaluamos el resultado
      if (authResult.success) {
        setActiveView('inicio');
      } else {
        // Si el usuario no canceló voluntariamente, mostramos el error real
        if (authResult.error !== 'user_cancel' && authResult.error !== 'app_cancel') {
          Alert.alert('Autenticación fallida', `Motivo de iOS: ${authResult.error}`);
        }
      }

    } catch (error) {
      console.error("Error Biométrico:", error);
      Alert.alert('Error', 'La validación biométrica falló a nivel de sistema.');
    }
    // ELIMINAMOS el bloque finally con setIsLoading(false)
  };

  const tourData = {
    inventario: { title: 'Inventario Avanzado', icon: 'inventory-2', content: 'Domina tu catálogo con precisión y cumple con la normativa legal vigente sin esfuerzo. Nuestro motor de inventario calcula automáticamente los precios finales basándose en tu costo, aplicando de inmediato los diferentes tipos de IVA y generando alertas preventivas si excedes el margen de ganancia máximo permitido por la SUNDDE. Además, su potente arquitectura multimoneda gestiona tus valores en tiempo real, respaldando toda tu información en nuestro sistema híbrido incluso si te quedas sin conexión a internet.' },
    modulos: { title: 'Módulos Seguros', icon: 'admin-panel-settings', content: 'NEXUS POS establece una separación inteligente de roles para maximizar la seguridad de tu comercio. El entorno de Administrador te otorga control gerencial absoluto para gestionar inventarios, empleados, respaldos y estadísticas globales. Por otro lado, el módulo de Cajera está diseñado para la máxima agilidad operativa, limitándose exclusivamente a la facturación rápida, el control de ingresos o gastos diarios y los cierres de caja, garantizando así que tus finanzas corporativas estén blindadas contra descuadres.' },
    reportes: { title: 'Reportes en Tiempo Real', icon: 'query-stats', content: 'Obtén una visión transparente y al instante de cada transacción realizada con nuestro avanzado registro histórico. El sistema te permite auditar las ventas dinámicamente, filtrando por sucursales o cajeras específicas, y buscando facturas exactas mediante el nombre o documento de identidad del cliente. Revisa al detalle los métodos de pago utilizados (divisas, efectivo o punto), junto con el desglose exacto de los productos vendidos e impuestos aplicados, asegurando una contabilidad impecable.' },
    soporte: { title: 'Soporte Multi-Sucursal', icon: 'store-mall-directory', content: 'Diseñado para escalar junto con tu visión empresarial, este módulo te permite expandir tu presencia física manteniendo una gestión totalmente centralizada. Registra y administra múltiples sedes comerciales desde un único panel maestro, asignando personal autorizado e inventarios de forma independiente a cada locación. Monitorea el rendimiento individual de tus sucursales y consolida la información gerencial en tiempo real, garantizando una operatividad fluida en todo tu ecosistema de negocios.' }
  };

  if (activeView === 'inicio') {
    return <Inicio onLogout={() => setActiveView('login')} />;
  }

  return (
    <View style={styles.root}>
      <KeyboardAvoidingView 
        style={styles.keyboardContainer} 
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <StatusBar barStyle="dark-content" backgroundColor="#ffffff" />
        
        <ScrollView 
          contentContainerStyle={styles.scrollContainer} 
          bounces={false} 
          showsVerticalScrollIndicator={false}
        >
          
          <View style={styles.headerContainer}>
            <View style={styles.triangleContainer}>
              <Image 
                source={require('./logo_nexus_sin_fondo.png')} 
                style={styles.logo} 
                resizeMode="contain"
              />
              <View style={styles.leftMask} />
              <View style={styles.rightMask} />
            </View>
            
            <View style={styles.blueSection}>
              <View style={styles.titleWrapper}>
                <Text style={styles.headerTitle}>NEXUS POS</Text>
              </View>
              <Text style={styles.headerSubtitle}>La gestión ágil que tu negocio merece</Text>

              <View style={styles.chipsWrapper}>
                <ScrollView 
                  horizontal 
                  showsHorizontalScrollIndicator={false} 
                  contentContainerStyle={styles.chipsContent}
                >
                  <TouchableOpacity style={styles.chip} onPress={() => setActiveView('inventario')} disabled={isLoading}>
                    <MaterialIcons name="inventory" size={14} color="#1d4ed8" />
                    <Text style={styles.chipText}>Inventario Avanzado</Text>
                  </TouchableOpacity>
                  
                  <TouchableOpacity style={styles.chip} onPress={() => setActiveView('modulos')} disabled={isLoading}>
                    <MaterialIcons name="admin-panel-settings" size={14} color="#1d4ed8" />
                    <Text style={styles.chipText}>Módulos Seguros</Text>
                  </TouchableOpacity>
                  
                  <TouchableOpacity style={styles.chip} onPress={() => setActiveView('reportes')} disabled={isLoading}>
                    <MaterialIcons name="query-stats" size={14} color="#1d4ed8" />
                    <Text style={styles.chipText}>Reportes en Tiempo Real</Text>
                  </TouchableOpacity>
                  
                  <TouchableOpacity style={styles.chip} onPress={() => setActiveView('soporte')} disabled={isLoading}>
                    <MaterialIcons name="store" size={14} color="#1d4ed8" />
                    <Text style={styles.chipText}>Soporte Multi-Sucursal</Text>
                  </TouchableOpacity>
                </ScrollView>
              </View>
            </View>
          </View>

          <View style={styles.formContainer}>
            
            {activeView === 'login' && (
              /* Envoltura sutil que se atenúa y bloquea clics mientras carga */
              <View style={[styles.viewWrapper, isLoading && styles.loadingWrapper]} pointerEvents={isLoading ? 'none' : 'auto'}>
                <Text style={styles.welcomeText}>¡BIENVENIDO DE VUELTA!</Text>
                <Text style={styles.title}>Inicia Sesión</Text>

                <View style={styles.inputGroup}>
                  <MaterialIcons name="email" size={20} color="#9ca3af" style={styles.inputIcon} />
                  <TextInput 
                    style={styles.input} 
                    placeholder="Correo Electrónico" 
                    placeholderTextColor="#9ca3af"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    value={email}
                    onChangeText={setEmail}
                    editable={!isLoading}
                  />
                </View>

                <View style={styles.inputGroup}>
                  <MaterialIcons name="lock" size={20} color="#9ca3af" style={styles.inputIcon} />
                  <TextInput 
                    style={styles.input} 
                    placeholder="Contraseña" 
                    placeholderTextColor="#9ca3af"
                    secureTextEntry
                    value={password}
                    onChangeText={setPassword}
                    editable={!isLoading}
                  />
                </View>

                {/* --- CONTENEDOR DE BOTONES --- */}
                <View style={styles.actionButtonsContainer}>
                  
                  <TouchableOpacity 
                    style={[styles.primaryButton, styles.loginButtonFlex, isLoading && styles.disabledButton]} 
                    onPress={handleLogin}
                  >
                    {isLoading ? (
                      <ActivityIndicator size="small" color="#ffffff" />
                    ) : (
                      <Text style={styles.primaryButtonText}>Entrar</Text>
                    )}
                  </TouchableOpacity>

                  <TouchableOpacity 
                    style={[styles.biometricButton, isLoading && styles.disabledButton]} 
                    onPress={handleBiometricAuth}
                  >
                    {isLoading ? (
                      <ActivityIndicator size="small" color="#ffffff" />
                    ) : (
                      <MaterialIcons name="fingerprint" size={32} color="#ffffff" />
                    )}
                  </TouchableOpacity>

                </View>

                <TouchableOpacity style={styles.linkButton}>
                  <Text style={styles.linkText}>¿Olvidaste tu contraseña?</Text>
                </TouchableOpacity>
              </View>
            )}

            {activeView !== 'login' && (
              <View style={styles.viewWrapper}>
                <TouchableOpacity style={styles.backButton} onPress={() => setActiveView('login')}>
                  <MaterialIcons name="arrow-back" size={14} color="#9ca3af" />
                  <Text style={styles.backButtonText}>VOLVER AL INICIO</Text>
                </TouchableOpacity>

                <View style={styles.tourHeader}>
                  <View style={styles.tourIconCircle}>
                    <MaterialIcons name={tourData[activeView].icon} size={28} color="#2563eb" />
                  </View>
                  <Text style={styles.tourTitle}>{tourData[activeView].title}</Text>
                </View>

                <View style={styles.tourContentBox}>
                  <Text style={styles.tourContentText} numberOfLines={5} ellipsizeMode="tail">
                    {tourData[activeView].content}
                  </Text>
                </View>
              </View>
            )}

            <View style={styles.spacer} />

            <View style={styles.trustBadges}>
              <View style={styles.badge}>
                <MaterialIcons name="verified-user" size={14} color="#6b7280" />
                <Text style={styles.badgeText}>HOMOLOGADO</Text>
              </View>
              <View style={styles.badge}>
                <MaterialIcons name="lock" size={14} color="#6b7280" />
                <Text style={styles.badgeText}>SEGURO</Text>
              </View>
              <View style={styles.badge}>
                <MaterialIcons name="support-agent" size={14} color="#6b7280" />
                <Text style={styles.badgeText}>SOPORTE 24/7</Text>
              </View>
            </View>

            <View style={styles.bcvBanner}>
              <View style={styles.bcvDot} />
              <Text style={styles.bcvText}>Servidores Nexus Online</Text>
              <Text style={styles.bcvDivider}>|</Text>
              <MaterialIcons name="attach-money" size={14} color="#16a34a" />
              <Text style={styles.bcvValue}>Tasa BCV: {tasaBcv}</Text>
            </View>

          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#ffffff' },
  keyboardContainer: { flex: 1 },
  scrollContainer: { flexGrow: 1, justifyContent: 'space-between', backgroundColor: '#1d4ed8' },
  headerContainer: { width: '100%', backgroundColor: '#ffffff' },
  triangleContainer: { width: '100%', height: 195, backgroundColor: '#ffffff', overflow: 'hidden', position: 'relative', alignItems: 'center', justifyContent: 'center', paddingTop: 0 },
  logo: { width: 120, height: 120, borderRadius: 24, backgroundColor: '#ffffff', zIndex: 5, marginTop: -8 },
  leftMask: { position: 'absolute', bottom: -115, left: -60, width: '66%', height: 200, backgroundColor: '#1d4ed8', transform: [{ rotate: '26deg' }], borderTopWidth: 3, borderTopColor: '#00f2fe', zIndex: 10 },
  rightMask: { position: 'absolute', bottom: -115, right: -60, width: '66%', height: 200, backgroundColor: '#1d4ed8', transform: [{ rotate: '-26deg' }], borderTopWidth: 3, borderTopColor: '#00f2fe', zIndex: 10 },
  blueSection: { backgroundColor: '#1d4ed8', alignItems: 'center', paddingBottom: 35, width: '100%' },
  titleWrapper: { borderBottomWidth: 1.5, borderBottomColor: 'rgba(96, 165, 250, 0.45)', paddingBottom: 6, marginBottom: 8, width: '80%', alignItems: 'center', marginTop: -4, zIndex: 20 },
  headerTitle: { fontSize: 28, fontWeight: '900', color: '#ffffff', letterSpacing: 1.5 },
  headerSubtitle: { fontSize: 14, color: '#bfdbfe', fontWeight: '300', textAlign: 'center' },
  chipsWrapper: { height: 40, marginTop: 25, width: '100%' },
  chipsContent: { paddingHorizontal: 20, alignItems: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255, 255, 255, 0.95)', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20, marginHorizontal: 5, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 3, elevation: 2 },
  chipText: { fontSize: 11, fontWeight: 'bold', color: '#1d4ed8', marginLeft: 5 },
  formContainer: { flex: 1, backgroundColor: '#ffffff', borderTopLeftRadius: 30, borderTopRightRadius: 30, paddingHorizontal: 25, paddingTop: 35, paddingBottom: 20, minHeight: 430 },
  
  viewWrapper: { flex: 1, transition: 'opacity 0.2s' },
  loadingWrapper: { opacity: 0.65 },

  welcomeText: { color: '#2563eb', fontSize: 11, fontWeight: 'bold', textAlign: 'center', letterSpacing: 1, marginBottom: 4 },
  title: { fontSize: 24, fontWeight: 'bold', color: '#1f2937', textAlign: 'center', marginBottom: 25 },
  inputGroup: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#f9fafb', borderWidth: 1, borderColor: '#e5e7eb', borderRadius: 12, marginBottom: 15, paddingHorizontal: 15, height: 55 },
  inputIcon: { marginRight: 10 },
  input: { flex: 1, height: '100%', color: '#374151', fontSize: 15 },
  
  actionButtonsContainer: { flexDirection: 'row', alignItems: 'center', marginTop: 10, width: '100%' },
  loginButtonFlex: { flex: 1, marginTop: 0, marginRight: 15 },
  
  primaryButton: { backgroundColor: '#2563eb', borderRadius: 12, height: 55, justifyContent: 'center', alignItems: 'center', marginTop: 10, shadowColor: '#2563eb', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 5, elevation: 4 },
  disabledButton: { backgroundColor: '#93c5fd', shadowOpacity: 0, elevation: 0 },
  primaryButtonText: { color: '#ffffff', fontSize: 16, fontWeight: 'bold' },
  
  biometricButton: { width: 55, height: 55, backgroundColor: '#1d4ed8', borderRadius: 12, justifyContent: 'center', alignItems: 'center', shadowColor: '#1d4ed8', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 5, elevation: 4 },

  linkButton: { marginTop: 20, alignItems: 'center', marginBottom: 10 },
  linkText: { color: '#2563eb', fontSize: 13, fontWeight: '600' },
  backButton: { position: 'absolute', top: 0, left: -5, flexDirection: 'row', alignItems: 'center', zIndex: 10, padding: 5 },
  backButtonText: { fontSize: 10, fontWeight: 'bold', color: '#9ca3af', marginLeft: 4, letterSpacing: 0.5 },
  tourHeader: { alignItems: 'center', marginTop: 25, marginBottom: 20 },
  tourIconCircle: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#eff6ff', borderWidth: 1, borderColor: '#dbeafe', justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  tourTitle: { fontSize: 22, fontWeight: 'bold', color: '#1f2937', textAlign: 'center' },
  tourContentBox: { backgroundColor: '#ffffff', padding: 18, borderRadius: 16, borderWidth: 1, borderColor: '#f3f4f6', shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 3, elevation: 1 },
  tourContentText: { fontSize: 13, color: '#4b5563', lineHeight: 22, textAlign: 'justify' },
  spacer: { flex: 1, minHeight: 30 },
  trustBadges: { flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', marginBottom: 15, paddingHorizontal: 10 },
  badge: { flexDirection: 'row', alignItems: 'center' },
  badgeText: { fontSize: 10, fontWeight: 'bold', color: '#6b7280', marginLeft: 4, letterSpacing: 0.5 },
  bcvBanner: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', backgroundColor: '#f3f4f6', paddingVertical: 10, borderRadius: 8 },
  bcvDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#22c55e', marginRight: 6 },
  bcvText: { fontSize: 10, color: '#4b5563', fontWeight: 'bold', textTransform: 'uppercase' },
  bcvDivider: { color: '#d1d5db', marginHorizontal: 8 },
  bcvValue: { fontSize: 11, fontWeight: 'bold', color: '#1d4ed8' }
});