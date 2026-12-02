import java.io.*;
import java.nio.file.*;
import java.security.*;
import java.util.*;
import java.util.jar.*;

// Dependency-free JDK verification of signed AAB, exact packaged web assets and compiled AAPT manifest.
class VerifyReleaseBundle {
  static final String CERT = "198d1a0680c47891a757649e7196155f2f9c829958bb5eae4a82ab13dd53c8f2";
  static final String ANDROID = "http://schemas.android.com/apk/res/android";
  static final String PUBLIC = "base/assets/public/";
  static void need(boolean ok, String message) { if (!ok) throw new IllegalStateException(message); }
  static String sha(byte[] data) throws Exception { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(data)); }
  static String str(byte[] b) { return new String(b, java.nio.charset.StandardCharsets.UTF_8); }
  record Field(int number, long value, byte[] bytes) {}
  static long varint(byte[] b, int[] p) {
    long v=0;
    for(int s=0;s<64;s+=7){need(p[0]<b.length,"Truncated manifest varint");int x=b[p[0]++]&255;v|=(long)(x&127)<<s;if((x&128)==0)return v;}
    throw new IllegalStateException("Oversized manifest varint");
  }
  static List<Field> fields(byte[] b) {
    List<Field> out=new ArrayList<>(); int[] p={0};
    while(p[0]<b.length){long tag=varint(b,p);int n=(int)(tag>>>3),w=(int)(tag&7);need(n>0,"Invalid manifest field");
      if(w==0)out.add(new Field(n,varint(b,p),null));
      else if(w==1||w==2||w==5){long l=w==2?varint(b,p):w==1?8:4;need(l>=0&&l<=b.length-p[0],"Truncated manifest field");int end=p[0]+(int)l;out.add(new Field(n,0,Arrays.copyOfRange(b,p[0],end)));p[0]=end;}
      else throw new IllegalStateException("Unknown manifest wire type");
    }return out;
  }
  static List<byte[]> many(byte[] b,int n){return fields(b).stream().filter(f->f.number()==n&&f.bytes()!=null).map(Field::bytes).toList();}
  static byte[] one(byte[] b,int n){var values=many(b,n);need(values.size()==1,"Missing/duplicate manifest field "+n);return values.get(0);}
  static String opt(byte[] b,int n){var values=many(b,n);need(values.size()<=1,"Duplicate manifest attribute");return values.isEmpty()?"":str(values.get(0));}
  static Map<String,String> attrs(byte[] element){Map<String,String> m=new HashMap<>();for(byte[] a:many(element,4)){String ns=opt(a,1),key=opt(a,2),value=opt(a,3);need(!key.isEmpty(),"Missing attribute name");need(ns.isEmpty()||ns.equals(ANDROID)||!Set.of("package","versionCode","versionName","compileSdkVersion","minSdkVersion","targetSdkVersion").contains(key),"Unexpected identity namespace");String prefix=ns.equals(ANDROID)?"android:":ns.isEmpty()?"":ns+":";need(m.put(prefix+key,value)==null,"Duplicate attribute "+key);}return m;}
  static void manifest(byte[] xml,String version,String code){byte[] root=one(xml,1);need(str(one(root,3)).equals("manifest"),"Not compiled Android manifest");var a=attrs(root);need("uk.co.blackwoodpublishing.sgeul".equals(a.get("package")),"Package identity changed");need(code.equals(a.get("android:versionCode"))&&version.equals(a.get("android:versionName")),"Version identity changed");need("36".equals(a.get("android:compileSdkVersion")),"Compile SDK changed");int sdk=0;for(byte[] node:many(root,5)){for(byte[] child:many(node,1)){if(!str(one(child,3)).equals("uses-sdk"))continue;sdk++;var x=attrs(child);need("24".equals(x.get("android:minSdkVersion"))&&"36".equals(x.get("android:targetSdkVersion")),"SDK identity changed");}}need(sdk==1,"Missing/duplicate SDK declaration");}
  static boolean signatureMetadata(String name){String u=name.toUpperCase(Locale.ROOT);return u.equals("META-INF/MANIFEST.MF")||u.matches("META-INF/[^/]+\\.(SF|RSA|DSA|EC)");}
  public static void main(String[] args) throws Exception {
    need(args.length==4,"Usage: java VerifyReleaseBundle.java bundle version code dist");Path file=Path.of(args[0]), dist=Path.of(args[3]);Set<String> seen=new HashSet<>(), packaged=new HashSet<>();int signed=0;boolean hasManifest=false;
    try(JarFile jar=new JarFile(file.toFile(),true)){
      var entries=jar.entries();while(entries.hasMoreElements()){
        JarEntry e=entries.nextElement();String n=e.getName();need(seen.add(n),"Duplicate archive entry");if(e.isDirectory())continue;
        need(!n.startsWith("/")&&!n.contains("\\")&&!Arrays.asList(n.split("/")).contains(".."),"Unsafe archive path");
        byte[] data;try(InputStream in=jar.getInputStream(e)){data=in.readAllBytes();}
        if(signatureMetadata(n))continue;
        var signers=e.getCodeSigners();need(signers!=null&&signers.length==1,"Missing/extra signer: "+n);var certs=signers[0].getSignerCertPath().getCertificates();need(!certs.isEmpty()&&CERT.equals(sha(certs.get(0).getEncoded())),"Wrong upload certificate: "+n);signed++;
        need(!n.toLowerCase(Locale.ROOT).endsWith(".so")&&!n.matches("[^/]+/lib/.*"),"Native library requires explicit 16 KB validation: "+n);
        if(n.equals("base/manifest/AndroidManifest.xml")){manifest(data,args[1],args[2]);hasManifest=true;}
        if(n.startsWith(PUBLIC)){String rel=n.substring(PUBLIC.length());Path target=dist.resolve(rel);need(Files.isRegularFile(target)&&Arrays.equals(Files.readAllBytes(target),data),"Packaged asset mismatch: "+rel);packaged.add(rel);}
      }
    }
    need(hasManifest&&signed>0,"Missing signed compiled manifest");Set<String> expected=new HashSet<>();try(var paths=Files.walk(dist)){paths.filter(Files::isRegularFile).forEach(p->expected.add(dist.relativize(p).toString().replace('\\','/')));}need(expected.equals(packaged)&&!packaged.isEmpty(),"Packaged asset inventory mismatch");
    System.out.println("{\"version\":\""+args[1]+"\",\"versionCode\":"+args[2]+",\"package\":\"uk.co.blackwoodpublishing.sgeul\",\"minSdk\":24,\"targetSdk\":36,\"compileSdk\":36,\"signedEntries\":"+signed+",\"packagedAssets\":"+packaged.size()+",\"nativeLibraries\":0,\"uploadCertificateSha256\":\""+CERT+"\",\"aabSha256\":\""+sha(Files.readAllBytes(file))+"\",\"bytes\":"+Files.size(file)+"}");
  }
}
